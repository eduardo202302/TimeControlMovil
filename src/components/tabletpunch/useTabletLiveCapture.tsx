import React, { useCallback, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { createLivenessSession } from "../../utils/tabletPunchApi";

/**
 * Captura real con el detector de Amplify embebido en el panel de cámara.
 * Solo en desarrollo: en producción el módulo sigue 100% con los mocks.
 */
export const LIVE_FACE_CAPTURE_ENABLED = __DEV__;

/** `code` que envía la vista nativa cuando el usuario toca la X del detector. */
const USER_CANCELLED_CODE = "UserCancelledException";

type LivenessModule = typeof import("expo-face-liveness-for-aws-amplify");

export type LiveCaptureStart = "started" | "failed" | "stale";
export type LiveCaptureOutcome = "complete" | "failed" | "cancelled";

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

  const start = useCallback(async (): Promise<LiveCaptureStart> => {
    const runId = ++runIdRef.current;
    const isCurrent = () => runIdRef.current === runId;
    try {
      const session = await createLivenessSession();
      if (!isCurrent()) return "stale";
      if (!session.ok) return "failed";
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
      return isCurrent() ? "failed" : "stale";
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
      onError={(event) =>
        finish(
          capture.runId,
          event.nativeEvent.code === USER_CANCELLED_CODE ? "cancelled" : "failed",
        )
      }
    />
  ) : null;

  return { detector, start, stop };
}
