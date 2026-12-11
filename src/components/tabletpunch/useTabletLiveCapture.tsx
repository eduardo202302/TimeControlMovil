import React, { useCallback, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { createLivenessSession } from "../../utils/tabletPunchApi";
import { classifyLivenessError, type LivenessErrorEvent } from "../../utils/tabletPunchRules";

/**
 * Captura real con el detector de Amplify embebido en el panel de cámara.
 * Solo en desarrollo: en producción el módulo sigue 100% con los mocks.
 */
export const LIVE_FACE_CAPTURE_ENABLED = __DEV__;

type LivenessModule = typeof import("expo-face-liveness-for-aws-amplify");

/** "unavailable": no se pudo crear la sesión, importar el módulo o pasar credenciales. */
export type LiveCaptureStart = "started" | "unavailable" | "stale";
/** "complete" o el evento del reductor según el `code` del onError nativo. */
export type LiveCaptureOutcome = "complete" | LivenessErrorEvent;

const wait = (ms: number) =>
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
 * nativo al terminar; el sessionId vive solo mientras el detector está montado.
 *
 * `cameraWaitMs` es el tiempo que la vista previa de expo-camera necesita para
 * soltar la cámara: se espera en paralelo con la creación de la sesión y
 * siempre antes de setAuthCredentials y de montar el detector.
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

  const start = useCallback(async (cameraWaitMs = 0): Promise<LiveCaptureStart> => {
    const runId = ++runIdRef.current;
    const isCurrent = () => runIdRef.current === runId;
    try {
      const [session] = await Promise.all([createLivenessSession(), wait(cameraWaitMs)]);
      if (!isCurrent()) return "stale";
      if (!session.ok) return "unavailable";
      const liveness = await import("expo-face-liveness-for-aws-amplify");
      moduleRef.current = liveness;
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
    } catch {
      return isCurrent() ? "unavailable" : "stale";
    }
  }, []);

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
      onAnalysisComplete={() => finish(capture.runId, "complete")}
      onError={(event) => finish(capture.runId, classifyLivenessError(event.nativeEvent.code))}
    />
  ) : null;

  return { detector, start, stop };
}
