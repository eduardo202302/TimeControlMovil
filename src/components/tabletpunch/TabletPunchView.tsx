import { Ionicons } from "@expo/vector-icons";
import { useCameraPermissions } from "expo-camera";
import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { BackHandler, Pressable, Text, View } from "react-native";
import { TEXT_MUTED } from "@/constants/colors";
import { useResponsive } from "@/constants/responsive";
import {
  MOCK_BREAK_TAGS,
  MOCK_SCENARIO,
  MOCK_USER_SETTINGS,
  mockCreateTabletPunch,
  mockIdentifyByFace,
  mockStartLivenessSession,
  TABLET_MOCK_SCENARIOS,
} from "@/constants/tabletPunchMock";
import { useSchoolStore } from "../../../store/useSchoolStore";
import type { UserSchedule } from "../../../types/typeStore/SchoolStoreType";
import type { Tag } from "../../utils/punchRules";
import {
  buildTabletPunchInput,
  CAMERA_RELEASE_MS,
  canReturnToIdle,
  canStartRecognition,
  getCameraAccess,
  getCameraWaitMs,
  getCapturePhase,
  getIdleBand,
  getPreviewReleaseMs,
  getTabletPunchLayout,
  INITIAL_TABLET_PUNCH_MACHINE,
  isCameraPreviewVisible,
  isTabletPunchRejected,
  PREVIEW_IDLE_SECONDS,
  reduceTabletPunch,
  resolveIdleTap,
  resolveTabletAction,
  ROTATE_TABLET_MESSAGE,
  UNSUPPORTED_DEVICE_MESSAGE,
  type TabletAction,
  type TabletIdleView,
} from "../../utils/tabletPunchRules";
import TabletCameraPane from "./TabletCameraPane";
import TabletCameraPreview from "./TabletCameraPreview";
import TabletClockCard from "./TabletClockCard";
import TabletStatusCard from "./TabletStatusCard";
import { createTabletPunchStyles } from "./tabletPunchStyles";
import {
  LIVE_FACE_CAPTURE_ENABLED,
  useTabletLiveCapture,
  type LiveCaptureOutcome,
} from "./useTabletLiveCapture";

interface PendingPunch {
  sessionId: string;
  schoolUserId: number;
  action: TabletAction;
  schedule: UserSchedule | null;
  now: Date;
}

export default function TabletPunchView() {
  const { width, height, scale, verticalScale, font } = useResponsive();
  const styles = useMemo(
    () => createTabletPunchStyles(scale, verticalScale, font),
    [scale, verticalScale, font],
  );
  const layout = getTabletPunchLayout(width, height);
  const todayHoliday = useSchoolStore((state) => state.todayHoliday);

  const [machine, dispatch] = useReducer(reduceTabletPunch, INITIAL_TABLET_PUNCH_MACHINE);
  const [countdownKey, setCountdownKey] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const pendingRef = useRef<PendingPunch | null>(null);
  const { flow, session } = machine;

  // Vista previa de la cámara en idle (solo __DEV__). La cámara la usan por
  // turnos la vista previa y el detector: cameraBusyUntilRef marca hasta
  // cuándo el último que la soltó puede seguir liberándola.
  const [idleView, setIdleView] = useState<TabletIdleView>("rest");
  const [previewFailed, setPreviewFailed] = useState(false);
  // Captura real: onAnalysisComplete ya llegó (la tarjeta pasa a Identificación).
  const [analysisComplete, setAnalysisComplete] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions({
    get: LIVE_FACE_CAPTURE_ENABLED,
  });
  const previewMountedRef = useRef(false);
  const cameraReadyRef = useRef(false);
  const cameraBusyUntilRef = useRef(0);
  const openPreviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestingPermissionRef = useRef(false);
  const cameraAccess = getCameraAccess({
    liveCapture: LIVE_FACE_CAPTURE_ENABLED,
    previewFailed,
    permission: cameraPermission,
  });
  const previewVisible = isCameraPreviewVisible(flow, idleView, cameraAccess);
  const effectiveIdleView: TabletIdleView = previewVisible ? "preview" : "rest";

  const markCameraBusy = useCallback((ms: number) => {
    cameraBusyUntilRef.current = Math.max(cameraBusyUntilRef.current, Date.now() + ms);
  }, []);

  const cancelOpenPreview = useCallback(() => {
    if (openPreviewTimerRef.current) clearTimeout(openPreviewTimerRef.current);
    openPreviewTimerRef.current = null;
  }, []);

  /** Monta la vista previa cuando el detector terminó de soltar la cámara. */
  const openPreview = useCallback(() => {
    cancelOpenPreview();
    const mount = () => {
      openPreviewTimerRef.current = null;
      cameraReadyRef.current = false;
      previewMountedRef.current = true;
      setIdleView("preview");
    };
    const waitMs = getCameraWaitMs(Date.now(), cameraBusyUntilRef.current);
    if (waitMs === 0) mount();
    else openPreviewTimerRef.current = setTimeout(mount, waitMs);
  }, [cancelOpenPreview]);

  /** Vuelve a reposo; si la vista previa estaba montada, reserva su liberación. */
  const closePreview = useCallback(() => {
    cancelOpenPreview();
    if (previewMountedRef.current) {
      previewMountedRef.current = false;
      markCameraBusy(getPreviewReleaseMs(cameraReadyRef.current));
    }
    cameraReadyRef.current = false;
    setIdleView("rest");
  }, [cancelOpenPreview, markCameraBusy]);

  const handlePreviewReady = useCallback(() => {
    cameraReadyRef.current = true;
  }, []);

  // La cámara no abrió (ocupada, sin permiso, error): el siguiente toque va
  // directo al detector como hoy; se vuelve a intentar tras usar el detector.
  const handlePreviewError = useCallback(() => {
    setPreviewFailed(true);
    closePreview();
  }, [closePreview]);

  // Inactividad: sin 2.º toque, se apaga la cámara y se vuelve a reposo.
  useEffect(() => {
    if (!previewVisible) return;
    const timer = setTimeout(closePreview, PREVIEW_IDLE_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [previewVisible, closePreview]);

  useEffect(() => cancelOpenPreview, [cancelOpenPreview]);

  const abortPending = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    pendingRef.current = null;
  }, []);

  const submitPunch = useCallback(async (controller: AbortController, tag?: Tag) => {
    const pending = pendingRef.current;
    if (!pending) return;
    const response = await mockCreateTabletPunch(
      {
        type: pending.action.type,
        status: "",
        schoolUserId: pending.schoolUserId,
        sessionId: pending.sessionId,
        latitude: 0,
        longitude: 0,
        schedule: pending.schedule,
        tagId: tag?.id,
      },
      controller.signal,
    );
    if (controller.signal.aborted) return;
    abortRef.current = null;
    pendingRef.current = null;
    if (isTabletPunchRejected(response)) {
      dispatch({ type: "punchFailed" });
      return;
    }
    dispatch({
      type: "punched",
      result: { status: response.data.status, punchedAt: pending.now },
      reason: tag,
    });
  }, []);

  const runRecognition = useCallback(async (controller: AbortController) => {
    const liveness = await mockStartLivenessSession(controller.signal);
    const identity = await mockIdentifyByFace(liveness.sessionId, controller.signal);
    if (controller.signal.aborted) return;
    if (!identity) {
      abortRef.current = null;
      dispatch({ type: "fail" });
      return;
    }
    const scenario = TABLET_MOCK_SCENARIOS[MOCK_SCENARIO];
    const now = new Date(scenario.nowRD);
    const input = buildTabletPunchInput({
      now,
      userSchedules: identity.userSchedules,
      punchesToday: identity.punchesToday,
      companySettings: scenario.companySettings,
      userSettings: MOCK_USER_SETTINGS,
      holiday: todayHoliday,
    });
    const action = resolveTabletAction({ ...input, hasBreakTags: MOCK_BREAK_TAGS.length > 0 });
    dispatch({ type: "identified", identity, action });
    if (!action) {
      abortRef.current = null;
      return;
    }
    pendingRef.current = {
      sessionId: liveness.sessionId,
      schoolUserId: identity.schoolUser.id,
      action,
      schedule: input.schedule,
      now,
    };
    if (action.requiresReason) {
      abortRef.current = null;
      return;
    }
    await submitPunch(controller);
  }, [todayHoliday, submitPunch]);

  // Solo __DEV__: el detector real reemplaza la espera del mock. Al completar
  // se sigue con el flujo mock (MOCK_FACE_RESULT), sin identify ni
  // /punches/tablet reales.
  const handleLiveOutcome = useCallback(
    (outcome: LiveCaptureOutcome) => {
      const controller = abortRef.current;
      if (!controller) return;
      // El detector ya se desmontó: Amplify suelta la cámara (unbindAll).
      markCameraBusy(CAMERA_RELEASE_MS);
      setPreviewFailed(false);
      if (outcome === "complete") {
        setAnalysisComplete(true);
        void runRecognition(controller);
        return;
      }
      abortPending();
      dispatch({ type: outcome });
    },
    [abortPending, runRecognition, markCameraBusy],
  );

  const {
    detector: liveDetector,
    start: startLiveCapture,
    stop: stopLiveCapture,
  } = useTabletLiveCapture(handleLiveOutcome);

  const stopPending = useCallback(() => {
    abortPending();
    stopLiveCapture();
    markCameraBusy(CAMERA_RELEASE_MS);
  }, [abortPending, stopLiveCapture, markCameraBusy]);

  useEffect(() => stopPending, [stopPending]);

  const handleStart = useCallback(async () => {
    // abortRef es el candado síncrono contra el doble toque.
    if (!canStartRecognition(flow) || abortRef.current || requestingPermissionRef.current) return;
    const tap = resolveIdleTap(effectiveIdleView, cameraAccess);
    if (tap === "openPreview") {
      openPreview();
      return;
    }
    if (tap === "requestPermission") {
      requestingPermissionRef.current = true;
      try {
        const permission = await requestCameraPermission();
        if (permission.granted) openPreview();
      } catch {
        // Sin respuesta del sistema: se queda en reposo.
      } finally {
        requestingPermissionRef.current = false;
      }
      return;
    }
    // 2.º toque: se desmonta la vista previa antes de pedir la cámara para Amplify.
    closePreview();
    setAnalysisComplete(false);
    const controller = new AbortController();
    abortRef.current = controller;
    dispatch({ type: "start" });
    if (LIVE_FACE_CAPTURE_ENABLED) {
      const started = await startLiveCapture(
        getCameraWaitMs(Date.now(), cameraBusyUntilRef.current),
      );
      // Fallo de red/sesión: vuelve a la espera sin gastar intento.
      if (started === "unavailable" && !controller.signal.aborted) {
        abortRef.current = null;
        dispatch({ type: "unavailable" });
      }
      return;
    }
    await runRecognition(controller);
  }, [
    flow,
    effectiveIdleView,
    cameraAccess,
    openPreview,
    closePreview,
    requestCameraPermission,
    startLiveCapture,
    runRecognition,
  ]);

  const handlePickReason = useCallback(
    (tag: Tag) => {
      if (flow.state !== "reason" || abortRef.current) return;
      const controller = new AbortController();
      abortRef.current = controller;
      void submitPunch(controller, tag);
    },
    [flow.state, submitPunch],
  );

  const handleCancel = useCallback(() => {
    stopPending();
    dispatch({ type: "cancel" });
  }, [stopPending]);

  const handleReset = useCallback(() => {
    stopPending();
    dispatch({ type: "reset" });
  }, [stopPending]);

  const restartCountdown = useCallback(() => setCountdownKey((key) => key + 1), []);

  // Solo __DEV__: Atrás cancela la captura y vuelve a la espera.
  const cancelOnBack = LIVE_FACE_CAPTURE_ENABLED && flow.state === "recognizing";
  useEffect(() => {
    if (!cancelOnBack) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      handleCancel();
      return true;
    });
    return () => subscription.remove();
  }, [cancelOnBack, handleCancel]);

  if (layout !== "landscape") {
    const unsupported = layout === "unsupported";
    return (
      <View style={[styles.screen, styles.unavailable]}>
        <Ionicons
          name={unsupported ? "phone-portrait-outline" : "tablet-landscape-outline"}
          size={scale(48)}
          color={TEXT_MUTED}
        />
        <Text style={styles.unavailableText}>
          {unsupported ? UNSUPPORTED_DEVICE_MESSAGE : ROTATE_TABLET_MESSAGE}
        </Text>
      </View>
    );
  }

  const canReturn = canReturnToIdle(flow);
  // Captura real en curso (solo __DEV__): misma tarjeta clara del mock, con
  // las filas según la fase y el Cancelar dentro de la tarjeta.
  const liveCapturing = LIVE_FACE_CAPTURE_ENABLED && flow.state === "recognizing";
  const capturePhase = getCapturePhase({ analysisComplete, identified: session != null });

  return (
    <Pressable
      style={[styles.screen, styles.row]}
      onPress={handleReset}
      disabled={!canReturn}
      accessible={canReturn}
      accessibilityRole={canReturn ? "button" : undefined}
      accessibilityLabel={canReturn ? "Volver al inicio" : undefined}
    >
      <TabletCameraPane
        flow={flow}
        session={session}
        tags={MOCK_BREAK_TAGS}
        countdownKey={countdownKey}
        onStart={handleStart}
        onCancel={handleCancel}
        onPickReason={handlePickReason}
        onAutoReturn={handleReset}
        liveDetector={liveDetector}
        cameraPreview={
          previewVisible ? (
            <TabletCameraPreview
              onReady={handlePreviewReady}
              onMountError={handlePreviewError}
              styles={styles}
            />
          ) : undefined
        }
        idleBand={getIdleBand(effectiveIdleView, cameraAccess)}
        cancelInCard={liveCapturing}
        // Hoy el backend no devuelve la captura: siempre silueta.
        capturedImageUri={undefined}
        styles={styles}
      />
      <View style={styles.panel}>
        <TabletClockCard styles={styles} />
        <TabletStatusCard
          flow={flow}
          session={session}
          onHistoryScroll={restartCountdown}
          capture={liveCapturing ? { phase: capturePhase, onCancel: handleCancel } : undefined}
          styles={styles}
        />
      </View>
    </Pressable>
  );
}
