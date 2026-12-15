import React, { useCallback, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { createLivenessSession } from "../../utils/tabletPunchApi";
import {
  classifyLivenessError,
  isLivenessDisabledMessage,
  type LivenessErrorEvent,
} from "../../utils/tabletPunchRules";

type LivenessModule = typeof import("expo-face-liveness-for-aws-amplify");

/**
 * "unavailable": no se pudo crear la sesión, importar el módulo o pasar
 * credenciales. "disabled": el servidor dice que la compañía no tiene
 * habilitada la prueba de vida (no es un fallo de conexión).
 */
export type LiveCaptureStart = "started" | "unavailable" | "disabled" | "stale";
/** "complete" con su sessionId o el evento del reductor según el `code` del onError nativo. */
export type LiveCaptureOutcome = { kind: "complete"; sessionId: string } | LivenessErrorEvent;

export const tabletLog = (...args: unknown[]) => {
  if (__DEV__) console.log("[tabletpunch]", ...args);
};

export const wait = (ms: number) =>
  ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : Promise.resolve();

interface LiveCapture {
  runId: number;
  Detector: LivenessModule["FaceLivenessDetectorView"];
  sessionId: string;
  region: string;
}

/**
 * Cada `start` toma un id de ejecución; `stop` y el fin de la captura lo
 * invalidan, así una sesión que llega tarde (cancelada o reemplazada) no
 * monta el detector ni dispara el resultado. Las credenciales STS solo pasan
 * por `setAuthCredentials` (nunca a estado ni a logs) y se borran del módulo
 * nativo al terminar.
 *
 * `handoffCamera` corre solo cuando la sesión ya está lista y antes de
 * setAuthCredentials y de montar el detector: ahí quien tenga la cámara (la
 * vista previa de expo-camera) la suelta y se espera su liberación. Si la
 * sesión falla no se llama, así la vista previa sigue viva.
 */
export function useTabletLiveCapture(onOutcome: (outcome: LiveCaptureOutcome) => void) {
  const [capture, setCapture] = useState<LiveCapture | null>(null);
  const runIdRef = useRef(0);
  const moduleRef = useRef<LivenessModule | null>(null);

  const release = useCallback(() => {
    setCapture(null);
    moduleRef.current?.clearAuthCredentials().catch(() => {});
  }, []);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    release();
  }, [release]);

  const start = useCallback(
    async (handoffCamera?: () => Promise<void>): Promise<LiveCaptureStart> => {
      const runId = ++runIdRef.current;
      const isCurrent = () => runIdRef.current === runId;
      try {
        const sessionStart = Date.now();
        const session = await createLivenessSession();
        tabletLog("sesión:", session.ok ? "ok" : "falló", `${Date.now() - sessionStart} ms`);
        if (!isCurrent()) return "stale";
        if (!session.ok) {
          if (isLivenessDisabledMessage(session.message)) {
            tabletLog("prueba de vida no habilitada en la compañía");
            return "disabled";
          }
          tabletLog("no disponible (sesión):", session.message);
          return "unavailable";
        }
        if (__DEV__) tabletLog("sessionId:", session.sessionId);
        const liveness = await import("expo-face-liveness-for-aws-amplify");
        moduleRef.current = liveness;
        if (!isCurrent()) return "stale";
        await handoffCamera?.();
        if (!isCurrent()) return "stale";
        await liveness.setAuthCredentials(session.credentials);
        if (!isCurrent()) {
          liveness.clearAuthCredentials().catch(() => {});
          return "stale";
        }
        setCapture({
          runId,
          Detector: liveness.FaceLivenessDetectorView,
          sessionId: session.sessionId,
          region: session.region,
        });
        return "started";
      } catch (error: any) {
        if (!isCurrent()) return "stale";
        tabletLog(
          "no disponible (captura):",
          `code=${error?.code ?? "—"}`,
          error?.message ?? "error desconocido",
        );
        return "unavailable";
      }
    },
    [],
  );

  const finish = (runId: number, outcome: LiveCaptureOutcome) => {
    if (runIdRef.current !== runId) return;
    runIdRef.current += 1;
    release();
    onOutcome(outcome);
  };

  const detector = capture ? (
    <capture.Detector
      key={capture.runId}
      style={StyleSheet.absoluteFill}
      sessionId={capture.sessionId}
      region={capture.region}
      disableStartView
      onAnalysisComplete={() => {
        if (__DEV__) tabletLog("sessionId:", capture.sessionId);
        finish(capture.runId, { kind: "complete", sessionId: capture.sessionId });
      }}
      onRotationChecked={(event) => tabletLog("rotación al montar el detector:", event.nativeEvent.rotationDegrees)}
      onError={(event) => {
        const outcome = classifyLivenessError(event.nativeEvent.code);
        if (outcome === "rotation") tabletLog("rotación no soportada:", event.nativeEvent.rotationDegrees);
        else tabletLog("detector onError:", event.nativeEvent.code ?? "sin código", "→", outcome);
        finish(capture.runId, outcome);
      }}
    />
  ) : null;

  return { detector, start, stop };
}
