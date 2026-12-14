import { Ionicons } from "@expo/vector-icons";
import { useCameraPermissions, type CameraView } from "expo-camera";
import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { BackHandler, Text, View } from "react-native";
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
import type { PunchCoordinates } from "../../utils/punchLocation";
import type { Tag } from "../../utils/punchRules";
import {
  identifyByLiveness,
  punchTablet,
  toImageDataUri,
  type PunchTabletResult,
} from "../../utils/tabletPunchApi";
import {
  ATTEMPTS_RESET_SECONDS,
  BREAK_TAGS_UNAVAILABLE_MESSAGE,
  buildTabletPunchInput,
  CAMERA_RELEASE_MS,
  canStartRecognition,
  describeNoTabletAction,
  formatOpenDayMessage,
  getCameraAccess,
  getCameraWaitMs,
  getCapturePhase,
  getHandoffStage,
  getIdleBand,
  getPreviewReleaseMs,
  getTabletNoActionMessage,
  getTabletOpenDay,
  getTabletPunchLayout,
  hasFailedAttempt,
  INITIAL_TABLET_PUNCH_MACHINE,
  isCameraPreviewVisible,
  isPreparingCamera,
  isTabletLocationRequired,
  LIVENESS_DISABLED_MESSAGE,
  LOCATION_UNAVAILABLE_MESSAGE,
  needsBreakTagsLoad,
  PREVIEW_IDLE_SECONDS,
  REASON_TIMEOUT_SECONDS,
  reduceTabletPunch,
  getCameraPaneTap,
  resolveIdleTap,
  resolveTabletAction,
  resolveTabletPunchedAt,
  ROTATE_TABLET_MESSAGE,
  UNSUPPORTED_DEVICE_MESSAGE,
  type CameraHandoffStage,
  type TabletAction,
  type TabletIdleView,
  type TabletPunchEvent,
} from "../../utils/tabletPunchRules";
import TabletCameraPane from "./TabletCameraPane";
import TabletCameraPreview from "./TabletCameraPreview";
import TabletFrozenFrame from "./TabletFrozenFrame";
import { deleteFrame, takeFrame } from "./tabletFrame";
import TabletClockCard from "./TabletClockCard";
import TabletStatusCard from "./TabletStatusCard";
import { createTabletPunchStyles } from "./tabletPunchStyles";
import { useTabletCompanyContext } from "./useTabletCompanyContext";
import {
  LIVE_FACE_CAPTURE_ENABLED,
  tabletLog as log,
  useTabletLiveCapture,
  type LiveCaptureOutcome,
  wait,
} from "./useTabletLiveCapture";
import { getTabletCoordinates, useTabletPositionRefresh } from "./useTabletPosition";

interface PendingPunch {
  sessionId: string;
  schoolUserId: number;
  action: TabletAction;
  schedule: UserSchedule | null;
  now: Date;
  coords: PunchCoordinates | null;
  livenessPassed: boolean;
}

export default function TabletPunchView() {
  const { width, height, scale, verticalScale, font } = useResponsive();
  const styles = useMemo(
    () => createTabletPunchStyles(scale, verticalScale, font),
    [scale, verticalScale, font],
  );
  const layout = getTabletPunchLayout(width, height);
  const todayHoliday = useSchoolStore((state) => state.todayHoliday);
  const company = useTabletCompanyContext();
  useTabletPositionRefresh();

  const [machine, dispatch] = useReducer(reduceTabletPunch, INITIAL_TABLET_PUNCH_MACHINE);
  const [countdownKey, setCountdownKey] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const pendingRef = useRef<PendingPunch | null>(null);
  const locationRef = useRef<Promise<PunchCoordinates | null> | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [punchSending, setPunchSending] = useState(false);
  const [activityKey, setActivityKey] = useState(0);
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
  const cameraRef = useRef<CameraView>(null);
  // Paso vista previa → detector (2.º toque). frameUriRef es la única copia
  // de la ruta del cuadro, para borrarlo pase lo que pase.
  const [handoff, setHandoff] = useState<{
    stage: Exclude<CameraHandoffStage, "detector">;
    frameUri: string | null;
  } | null>(null);
  const frameUriRef = useRef<string | null>(null);
  const cameraAccess = getCameraAccess({
    liveCapture: LIVE_FACE_CAPTURE_ENABLED,
    previewFailed,
    permission: cameraPermission,
  });
  const previewVisible = isCameraPreviewVisible(
    flow,
    idleView,
    cameraAccess,
    handoff?.stage ?? null,
  );
  const effectiveIdleView: TabletIdleView =
    previewVisible && flow.state === "idle" ? "preview" : "rest";

  /** Quita el cuadro congelado y borra su archivo del caché. */
  const clearHandoff = useCallback(() => {
    deleteFrame(frameUriRef.current);
    frameUriRef.current = null;
    setHandoff(null);
  }, []);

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

  // Inactividad: sin 2.º toque, se apaga la cámara y se vuelve a reposo. No
  // corre mientras se crea la sesión con la vista previa viva.
  const previewWaiting = previewVisible && flow.state === "idle";
  useEffect(() => {
    if (!previewWaiting) return;
    const timer = setTimeout(closePreview, PREVIEW_IDLE_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [previewWaiting, closePreview]);

  useEffect(() => cancelOpenPreview, [cancelOpenPreview]);

  const abortPending = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    pendingRef.current = null;
    locationRef.current = null;
    setPunchSending(false);
  }, []);

  const endRun = useCallback((event: TabletPunchEvent) => {
    abortRef.current = null;
    pendingRef.current = null;
    locationRef.current = null;
    setPunchSending(false);
    if (event.type !== "punched") setCapturedImage(null);
    log("fin:", event.type, "message" in event ? event.message : "");
    dispatch(event);
  }, []);

  const finishPunch = useCallback(
    (result: PunchTabletResult, punchedAt: Date, reason?: Tag) => {
      if (result.ok) {
        endRun({ type: "punched", result: { status: result.event.status, punchedAt }, reason });
      } else if (result.kind === "attempt") {
        endRun({ type: "punchFailed" });
      } else {
        endRun({
          type: result.kind === "message" ? "punchMessage" : "punchUnavailable",
          message: result.message,
        });
      }
    },
    [endRun],
  );

  const submitPunch = useCallback(async (controller: AbortController, tag?: Tag) => {
    const pending = pendingRef.current;
    if (!pending) return;
    const request = {
      type: pending.action.type,
      schoolUserId: pending.schoolUserId,
      sessionId: pending.sessionId,
      ...pending.coords,
      schedule: pending.schedule,
      tagId: tag?.id,
    };
    if (LIVE_FACE_CAPTURE_ENABLED) {
      log("ponche: enviando", request.type, tag ? "con motivo" : "");
      setPunchSending(true);
    }
    const sentAt = new Date();
    const result = LIVE_FACE_CAPTURE_ENABLED
      ? await punchTablet(request, controller.signal)
      : await mockCreateTabletPunch(request, controller.signal);
    if (controller.signal.aborted) return;
    if (LIVE_FACE_CAPTURE_ENABLED) {
      log("ponche:", result.ok ? result.event.status : `${result.kind} ${result.message}`);
    }
    // Hora real: la que guardó el servidor (respaldo: hora local del envío).
    // Los mocks conservan la hora fija del escenario.
    const punchedAt =
      LIVE_FACE_CAPTURE_ENABLED && result.ok
        ? resolveTabletPunchedAt(result.event, sentAt)
        : pending.now;
    if (pending.livenessPassed) finishPunch(result, punchedAt, tag);
    else endRun({ type: "fail" });
  }, [finishPunch, endRun]);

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
      permissions: identity.permissionsToday,
      companySettings: scenario.companySettings,
      userSettings: MOCK_USER_SETTINGS,
      holiday: todayHoliday,
    });
    const action = resolveTabletAction({ ...input, hasBreakTags: MOCK_BREAK_TAGS.length > 0 });
    dispatch({
      type: "identified",
      identity,
      action,
      ...(action ? {} : { noActionMessage: getTabletNoActionMessage(input) }),
    });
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
      coords: null,
      livenessPassed: true,
    };
    if (action.requiresReason) {
      abortRef.current = null;
      return;
    }
    await submitPunch(controller);
  }, [todayHoliday, submitPunch]);

  const runLiveRecognition = useCallback(
    async (controller: AbortController, sessionId: string) => {
      log("identify: enviando");
      const identified = await identifyByLiveness(sessionId, controller.signal);
      if (controller.signal.aborted) return;
      if (!identified.ok) {
        log("identify:", identified.kind, identified.message);
        endRun({ type: identified.kind === "attempt" ? "fail" : "unavailable" });
        return;
      }
      const { identity, referenceImageBase64, livenessPassed } = identified;
      log(
        "identify: ok",
        identity.schoolUser.id,
        livenessPassed ? "liveness ok" : "liveness fallido",
        referenceImageBase64 ? "con captura" : "sin captura",
      );
      if (livenessPassed && referenceImageBase64) {
        setCapturedImage(toImageDataUri(referenceImageBase64));
      }
      const endOrFail = (event: TabletPunchEvent) =>
        endRun(livenessPassed ? event : { type: "fail" });
      const openDay = getTabletOpenDay(identity);
      if (openDay) {
        log("jornada pendiente de otro día: sin acción");
        endOrFail({ type: "notice", message: formatOpenDayMessage(openDay) });
        return;
      }
      const now = new Date();
      const input = buildTabletPunchInput({
        now,
        userSchedules: identity.userSchedules,
        punchesToday: identity.punchesToday,
        permissions: identity.permissionsToday,
        companySettings: company.settings,
        userSettings: identity.schoolUser.settings,
        holiday: company.holiday,
      });
      let action = resolveTabletAction({
        ...input,
        hasBreakTags: (company.breakTags?.length ?? 0) > 0,
      });
      if (action && needsBreakTagsLoad(action, company.breakTags, company.settings)) {
        log("motivos: nunca cargados, se piden ahora");
        const tags = await company.loadBreakTags();
        if (controller.signal.aborted) return;
        if (!tags) {
          log("motivos: no disponibles");
          endOrFail({ type: "notice", message: BREAK_TAGS_UNAVAILABLE_MESSAGE });
          return;
        }
        action = { ...action, requiresReason: tags.length > 0 };
      }
      log("acción:", action?.type ?? "ninguna", "· permisos:", identity.permissionsToday.length);
      if (!action) {
        log("sin acción:", describeNoTabletAction(input));
        if (livenessPassed) {
          dispatch({
            type: "identified",
            identity,
            action,
            noActionMessage: getTabletNoActionMessage(input),
          });
        } else endRun({ type: "fail" });
        abortRef.current = null;
        locationRef.current = null;
        return;
      }
      const coords = await locationRef.current;
      if (controller.signal.aborted) return;
      if (livenessPassed) dispatch({ type: "identified", identity, action });
      if (!coords && isTabletLocationRequired(identity.schoolUser.settings, company.settings)) {
        endOrFail({ type: "punchUnavailable", message: LOCATION_UNAVAILABLE_MESSAGE });
        return;
      }
      if (!coords) log("ubicación: sin coordenadas, validación apagada");
      pendingRef.current = {
        sessionId,
        schoolUserId: identity.schoolUser.id,
        action,
        schedule: input.schedule,
        now,
        coords,
        livenessPassed,
      };
      if (action.requiresReason && livenessPassed) {
        log("motivo: esperando");
        abortRef.current = null;
        return;
      }
      await submitPunch(controller);
    },
    [company, endRun, submitPunch],
  );

  const handleLiveOutcome = useCallback(
    (outcome: LiveCaptureOutcome) => {
      const controller = abortRef.current;
      if (!controller) return;
      // El detector ya se desmontó: Amplify suelta la cámara (unbindAll).
      markCameraBusy(CAMERA_RELEASE_MS);
      clearHandoff();
      setPreviewFailed(false);
      if (typeof outcome === "object") {
        setAnalysisComplete(true);
        log("detector: análisis completo");
        void runLiveRecognition(controller, outcome.sessionId);
        return;
      }
      log("detector:", outcome);
      abortPending();
      dispatch({ type: outcome });
    },
    [abortPending, runLiveRecognition, markCameraBusy, clearHandoff],
  );

  const {
    detector: liveDetector,
    start: startLiveCapture,
    stop: stopLiveCapture,
  } = useTabletLiveCapture(handleLiveOutcome);

  // También al desmontar la pantalla: borra el cuadro si quedaba alguno.
  const stopPending = useCallback(() => {
    abortPending();
    stopLiveCapture();
    markCameraBusy(CAMERA_RELEASE_MS);
    clearHandoff();
    setCapturedImage(null);
  }, [abortPending, stopLiveCapture, markCameraBusy, clearHandoff]);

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
    // 2.º toque desde la vista previa: sigue viva mientras se crea la sesión.
    // Sin vista previa (sin permiso, producción) se arranca como siempre.
    const fromPreview = LIVE_FACE_CAPTURE_ENABLED && effectiveIdleView === "preview";
    if (!fromPreview) closePreview();
    setAnalysisComplete(false);
    setCapturedImage(null);
    const controller = new AbortController();
    abortRef.current = controller;
    dispatch({ type: "start" });
    if (LIVE_FACE_CAPTURE_ENABLED) {
      const waitForCamera = () => wait(getCameraWaitMs(Date.now(), cameraBusyUntilRef.current));
      // Sesión lista: cuadro congelado, desmontar la vista previa, esperar su
      // liberación. Después el hook pasa credenciales y monta el detector.
      const handoffFromPreview = async () => {
        const frameUri = await takeFrame(cameraRef.current);
        if (controller.signal.aborted) {
          deleteFrame(frameUri);
          return;
        }
        frameUriRef.current = frameUri;
        setHandoff({ stage: "frozen", frameUri });
        closePreview();
        await waitForCamera();
      };
      if (fromPreview) setHandoff({ stage: "session", frameUri: null });
      locationRef.current = getTabletCoordinates();
      log("sesión: creando");
      const started = await startLiveCapture(fromPreview ? handoffFromPreview : waitForCamera);
      log("sesión:", started);
      // Fallo de red/sesión: vuelve a la espera sin gastar intento. Si falló
      // al crear la sesión, la vista previa sigue viva.
      if (started === "unavailable" && !controller.signal.aborted) {
        clearHandoff();
        endRun({ type: "unavailable" });
      }
      // Compañía sin prueba de vida: aviso fijo, sin gastar intento.
      if (started === "disabled" && !controller.signal.aborted) {
        clearHandoff();
        endRun({ type: "notice", message: LIVENESS_DISABLED_MESSAGE });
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
    clearHandoff,
    requestCameraPermission,
    startLiveCapture,
    runRecognition,
    endRun,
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

  // Cancelar también apaga la vista previa si seguía viva creando la sesión.
  const handleCancel = useCallback(() => {
    log("cancelado");
    stopPending();
    closePreview();
    dispatch({ type: "cancel" });
  }, [stopPending, closePreview]);

  useEffect(() => {
    if (flow.state !== "reason") return;
    const timer = setTimeout(() => {
      if (!abortRef.current) handleCancel();
    }, REASON_TIMEOUT_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [flow.state, handleCancel]);

  const attemptsResetPending = hasFailedAttempt(flow);
  useEffect(() => {
    if (!attemptsResetPending) return;
    const timer = setTimeout(() => {
      log("intentos reiniciados por inactividad");
      dispatch({ type: "attemptsExpired" });
    }, ATTEMPTS_RESET_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [attemptsResetPending, activityKey]);

  const markActivity = useCallback(() => setActivityKey((key) => key + 1), []);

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
      if (!punchSending) handleCancel();
      return true;
    });
    return () => subscription.remove();
  }, [cancelOnBack, punchSending, handleCancel]);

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

  const paneTap = getCameraPaneTap(flow);
  // Captura real en curso (solo __DEV__): misma tarjeta clara del mock, con
  // las filas según la fase y el Cancelar dentro de la tarjeta.
  const liveCapturing = LIVE_FACE_CAPTURE_ENABLED && flow.state === "recognizing";
  const capturePhase = getCapturePhase({ analysisComplete, identified: session != null });
  const handoffStage = getHandoffStage(handoff?.stage ?? null, liveDetector != null);

  return (
    <View
      style={[styles.screen, styles.row]}
      onTouchStart={attemptsResetPending ? markActivity : undefined}
    >
      <TabletCameraPane
        flow={flow}
        session={session}
        tags={LIVE_FACE_CAPTURE_ENABLED ? (company.breakTags ?? []) : MOCK_BREAK_TAGS}
        countdownKey={countdownKey}
        onPaneTap={paneTap === "start" ? handleStart : paneTap === "return" ? handleReset : undefined}
        paneTapIsReturn={paneTap === "return"}
        onCancel={handleCancel}
        onPickReason={handlePickReason}
        onAutoReturn={handleReset}
        liveDetector={liveDetector}
        cameraPreview={
          previewVisible ? (
            <TabletCameraPreview
              cameraRef={cameraRef}
              onReady={handlePreviewReady}
              onMountError={handlePreviewError}
              styles={styles}
            />
          ) : undefined
        }
        idleBand={getIdleBand(effectiveIdleView, cameraAccess)}
        cancelInCard={liveCapturing}
        frozenFrame={
          // En "session" se ve la vista previa viva; si se cayó, el spinner.
          handoff && (handoffStage !== "session" || !previewVisible) ? (
            <TabletFrozenFrame
              uri={handoff.frameUri}
              fading={handoffStage === "detector"}
              onFaded={clearHandoff}
              styles={styles}
            />
          ) : undefined
        }
        preparingCamera={isPreparingCamera(handoffStage)}
        capturedImageUri={capturedImage ?? undefined}
        styles={styles}
      />
      <View style={styles.panel}>
        <TabletClockCard styles={styles} />
        <TabletStatusCard
          flow={flow}
          session={session}
          onHistoryScroll={restartCountdown}
          holiday={LIVE_FACE_CAPTURE_ENABLED ? company.holiday : todayHoliday}
          capture={
            liveCapturing
              ? { phase: capturePhase, onCancel: punchSending ? undefined : handleCancel }
              : undefined
          }
          styles={styles}
        />
      </View>
    </View>
  );
}
