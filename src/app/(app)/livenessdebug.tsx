import axios from "axios";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  CARD_BACKGROUND,
  CARD_BORDER,
  ERROR_COLOR,
  PRIMARY_COLOR,
  TEXT_PRIMARY,
} from "@/constants/colors";
import { FONT_MD, FONT_SM, RADIUS_MD, useResponsive } from "@/constants/responsive";
import { createLivenessSession } from "@/utils/tabletPunchApi";

type LivenessModule = typeof import("expo-face-liveness-for-aws-amplify");

const LIVENESS_SESSION_PATH = "/punches/liveness/session";

const SECRET_KEYS = new Set(["accessKeyId", "secretAccessKey", "sessionToken"]);

interface RawCapture {
  received: boolean;
  body: unknown;
  error: { status: unknown; code: unknown; message: unknown; elapsedMs: number } | null;
}

function isLivenessRequest(url: unknown): boolean {
  return typeof url === "string" && url.endsWith(LIVENESS_SESSION_PATH);
}

function describeRawResponse(raw: RawCapture): string {
  if (!raw.received) return "Respuesta cruda: sin respuesta del servidor";
  const body = raw.body;
  if (!body || typeof body !== "object") return `Respuesta cruda: cuerpo no es objeto (${typeof body})`;
  const { success, message, data } = body as Record<string, unknown>;
  const text = typeof message === "string" ? message : JSON.stringify(message);
  const credentials =
    data && typeof data === "object" ? (data as Record<string, unknown>).credentials : undefined;
  const credentialsState =
    credentials === null ? "null" : credentials === undefined ? "ausente" : "presente";
  return `Respuesta cruda: success=${JSON.stringify(success)} message=${text} data.credentials=${credentialsState}`;
}

function describeRequestError(raw: RawCapture): string[] {
  if (!raw.error) return [];
  const { status, code, message, elapsedMs } = raw.error;
  const lines = [`Error HTTP: status=${status} code=${code} message=${message} tiempo=${elapsedMs}ms`];
  if (raw.received) {
    const body = JSON.stringify(raw.body, (key, value) => {
      if (SECRET_KEYS.has(key)) return undefined;
      if (key === "credentials" && value !== null) return "[omitido]";
      return value;
    });
    lines.push(`Cuerpo del error: ${body}`);
  }
  return lines;
}

async function createLivenessSessionWithRaw() {
  const raw: RawCapture = { received: false, body: undefined, error: null };
  const startedAt = Date.now();
  const interceptor = axios.interceptors.response.use(
    (response) => {
      if (isLivenessRequest(response.config?.url)) Object.assign(raw, { received: true, body: response.data });
      return response;
    },
    (error) => {
      if (isLivenessRequest(error?.config?.url)) {
        raw.error = {
          status: error?.response?.status,
          code: error?.code,
          message: error?.message,
          elapsedMs: Date.now() - startedAt,
        };
        if (error?.response) Object.assign(raw, { received: true, body: error.response.data });
      }
      return Promise.reject(error);
    },
  );
  try {
    return { session: await createLivenessSession(), raw };
  } finally {
    axios.interceptors.response.eject(interceptor);
  }
}

interface DetectorSession {
  module: LivenessModule;
  sessionId: string;
  region: string;
}

export default function LivenessDebugScreen() {
  const { scale, verticalScale, font } = useResponsive();
  const styles = useMemo(() => createStyles(scale, verticalScale, font), [scale, verticalScale, font]);
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [detector, setDetector] = useState<DetectorSession | null>(null);
  // `busy` es estado: no frena un segundo onPress que llegue antes del
  // re-render. El ref corta en seco y el id descarta pruebas reemplazadas o
  // cerradas para que una ejecución vieja no abra el detector.
  const inFlightRef = useRef(false);
  const runIdRef = useRef(0);

  // La tableta es horizontal obligatorio: la prueba se hace en horizontal.
  // Al salir se vuelve al vertical del manifest (en sw600dp con API 36
  // Android ignora ambos bloqueos).
  useFocusEffect(
    useCallback(() => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
      return () => {
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      };
    }, []),
  );

  const addLog = useCallback((line: string) => {
    console.log(`[livenessdebug] ${line}`);
    setLog((prev) => [...prev, `${new Date().toLocaleTimeString()}  ${line}`]);
  }, []);

  const start = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    const runId = ++runIdRef.current;
    const isCurrent = () => runIdRef.current === runId;
    const discarded = () => {
      addLog(`Prueba #${runId} descartada (cerrada o reemplazada)`);
    };
    setDetector(null);
    setBusy(true);
    try {
      addLog(`— Nueva prueba #${runId} —`);
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!isCurrent()) return discarded();
      addLog(`Permiso de cámara: ${permission.status}`);
      if (permission.status !== "granted") return;
      const { session, raw } = __DEV__
        ? await createLivenessSessionWithRaw()
        : { session: await createLivenessSession(), raw: null };
      if (!isCurrent()) return discarded();
      if (!session.ok) {
        addLog(`Sesión fallida: ${session.message}`);
        if (__DEV__ && raw) {
          addLog(describeRawResponse(raw));
          describeRequestError(raw).forEach(addLog);
        }
        return;
      }
      addLog(`Sesión creada #${runId}: ${session.sessionId} (${session.region})`);
      const liveness = await import("expo-face-liveness-for-aws-amplify");
      if (!isCurrent()) return discarded();
      await liveness.setAuthCredentials(session.credentials);
      if (!isCurrent()) return discarded();
      addLog(`setAuthCredentials OK #${runId}`);
      setDetector({ module: liveness, sessionId: session.sessionId, region: session.region });
      addLog(`Detector abierto #${runId}`);
    } catch (error: any) {
      addLog(`Excepción #${runId}: ${error?.message ?? String(error)}`);
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }, [addLog]);

  const close = useCallback(() => {
    // Invalida una prueba en curso para que no reabra el detector.
    runIdRef.current += 1;
    setDetector(null);
    addLog("Detector cerrado");
  }, [addLog]);

  useEffect(() => {
    if (!detector) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => subscription.remove();
  }, [detector, close]);

  const Detector = detector?.module.FaceLivenessDetectorView;

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <TouchableOpacity
          style={[styles.button, busy && styles.buttonDisabled]}
          onPress={start}
          disabled={busy}
        >
          <Text style={styles.buttonText}>{busy ? "Iniciando…" : "Iniciar prueba"}</Text>
        </TouchableOpacity>
        <ScrollView style={styles.log} contentContainerStyle={styles.logContent}>
          {log.map((line, index) => (
            <Text key={index} style={styles.logLine}>
              {line}
            </Text>
          ))}
        </ScrollView>
      </SafeAreaView>
      {detector && Detector && (
        <View style={styles.overlay}>
          <Detector
            style={styles.detector}
            sessionId={detector.sessionId}
            region={detector.region}
            disableStartView
            onAnalysisComplete={(event) => {
              addLog(`onAnalysisComplete: ${event.nativeEvent.sessionId}`);
              close();
            }}
            onError={(event) => {
              const { code, message, recoverySuggestion } = event.nativeEvent;
              addLog(`onError: code=${code} message=${message} recoverySuggestion=${recoverySuggestion}`);
              close();
            }}
          />
          <View style={styles.closeBar} pointerEvents="box-none">
            <TouchableOpacity style={[styles.closeButton, styles.retryButton]} onPress={start}>
              <Text style={styles.closeText}>Cerrar y volver a probar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.closeButton} onPress={close}>
              <Text style={styles.closeText}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

function createStyles(
  scale: (n: number) => number,
  verticalScale: (n: number) => number,
  font: (n: number) => number,
) {
  return StyleSheet.create({
    root: { flex: 1 },
    container: { flex: 1, padding: scale(16), gap: verticalScale(12) },
    button: {
      backgroundColor: PRIMARY_COLOR,
      borderRadius: scale(RADIUS_MD),
      paddingVertical: verticalScale(14),
      alignItems: "center",
    },
    buttonDisabled: { opacity: 0.6 },
    buttonText: { color: CARD_BACKGROUND, fontSize: font(FONT_MD), fontWeight: "600" },
    log: {
      flex: 1,
      backgroundColor: CARD_BACKGROUND,
      borderColor: CARD_BORDER,
      borderWidth: 1,
      borderRadius: scale(RADIUS_MD),
    },
    logContent: { padding: scale(12), gap: verticalScale(6) },
    logLine: { color: TEXT_PRIMARY, fontSize: font(FONT_SM), fontFamily: "monospace" },
    overlay: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: CARD_BACKGROUND,
    },
    detector: { flex: 1 },
    closeBar: {
      position: "absolute",
      top: 0,
      right: 0,
      flexDirection: "row",
      padding: scale(12),
      gap: scale(8),
    },
    closeButton: {
      backgroundColor: ERROR_COLOR,
      borderRadius: scale(RADIUS_MD),
      paddingHorizontal: scale(16),
      paddingVertical: verticalScale(8),
    },
    retryButton: { backgroundColor: PRIMARY_COLOR },
    closeText: { color: CARD_BACKGROUND, fontSize: font(FONT_MD), fontWeight: "600" },
  });
}
