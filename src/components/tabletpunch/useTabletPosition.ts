import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useSchoolStore } from "../../../store/useSchoolStore";
import { expoLocationApi } from "../../utils/locationApi";
import { getBestEffortCoordinates, type PunchCoordinates } from "../../utils/punchLocation";
import {
  getValidTabletPosition,
  parseDevCoordinates,
  planTabletLocation,
  resolveTabletCoordinates,
  shouldRequestTabletLocationPermission,
  TABLET_POSITION_REFRESH_MS,
  TABLET_POSITION_RETRY_MS,
} from "../../utils/tabletPunchRules";
import { tabletLog as log } from "./useTabletLiveCapture";

const LOCATION_TIMEOUT_MS = 10_000;

const DEV_COORDINATES = __DEV__
  ? parseDevCoordinates(process.env.EXPO_PUBLIC_TABLET_DEV_COORDS)
  : null;

// Compartidos por la pantalla y el ponche: una sola lectura a la vez, y la
// hora del último fallo para no repetir la espera de ~10 s en cada toque.
let freshRead: Promise<PunchCoordinates | null> | null = null;
let lastFailureAt: number | null = null;

function readFreshPosition(origin: "foco" | "ciclo" | "ponche"): Promise<PunchCoordinates | null> {
  if (freshRead) return freshRead;
  const start = Date.now();
  const run = getBestEffortCoordinates(expoLocationApi, LOCATION_TIMEOUT_MS).then((coords) => {
    if (coords) {
      useSchoolStore.getState().setTabletPosition({ coords, at: Date.now() });
      lastFailureAt = null;
    } else {
      lastFailureAt = Date.now();
    }
    log(`ubicación (${origin}): lectura nueva`, coords ? "ok" : "no disponible", `${Date.now() - start} ms`);
    return coords;
  });
  freshRead = run;
  void run.finally(() => {
    if (freshRead === run) freshRead = null;
  });
  return run;
}

async function ensureLocationPermission(): Promise<void> {
  const permission = await expoLocationApi.getForegroundPermissionsAsync().catch(() => null);
  if (!permission || !shouldRequestTabletLocationPermission(permission)) return;
  const result = await expoLocationApi.requestForegroundPermissionsAsync().catch(() => null);
  log("ubicación: permiso solicitado,", result?.status ?? "sin respuesta");
}

function withFallback(fresh: PunchCoordinates | null): PunchCoordinates | null {
  const coords = resolveTabletCoordinates(fresh, useSchoolStore.getState().tabletPosition, DEV_COORDINATES);
  if (!fresh && coords) log("ubicación: respaldo DEV");
  return coords;
}

export function getTabletCoordinates(): Promise<PunchCoordinates | null> {
  const saved = useSchoolStore.getState().tabletPosition;
  const nowMs = Date.now();
  const valid = getValidTabletPosition(saved, nowMs);
  const pending = freshRead;
  const plan = planTabletLocation({
    hasValidSaved: valid !== null,
    inFlight: pending !== null,
    lastFailureAt,
    nowMs,
  });
  switch (plan) {
    case "saved":
      log("ubicación: guardada,", `${Math.round((nowMs - (saved?.at ?? nowMs)) / 60_000)} min`);
      return Promise.resolve(valid);
    case "fallback":
      log(
        "ubicación: sin lectura (falló hace",
        `${Math.round((nowMs - (lastFailureAt ?? nowMs)) / 1000)} s), reintento al ponchar tras`,
        `${TABLET_POSITION_RETRY_MS / 1000} s`,
      );
      return Promise.resolve(withFallback(null));
    case "join":
      log("ubicación: esperando la lectura en curso");
      return (pending ?? readFreshPosition("ponche")).then(withFallback);
    default:
      return readFreshPosition("ponche").then(withFallback);
  }
}

export function useTabletPositionRefresh(): void {
  useFocusEffect(
    useCallback(() => {
      void ensureLocationPermission().then(() => readFreshPosition("foco"));
      const timer = setInterval(() => void readFreshPosition("ciclo"), TABLET_POSITION_REFRESH_MS);
      return () => clearInterval(timer);
    }, []),
  );
}
