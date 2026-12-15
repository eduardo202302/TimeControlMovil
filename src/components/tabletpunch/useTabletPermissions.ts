import { useCameraPermissions } from "expo-camera";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { expoLocationApi } from "../../utils/locationApi";
import {
  getMissingTabletPermissions,
  PERMISSIONS_READ_TIMEOUT_MS,
  type TabletPermissionStatus,
} from "../../utils/tabletPunchRules";
import { wait } from "./useTabletLiveCapture";

export function useTabletPermissions(locationRequired: boolean) {
  const [camera, requestCamera, getCamera] = useCameraPermissions();
  const [location, setLocation] = useState<TabletPermissionStatus | null>(null);
  const [readIncomplete, setReadIncomplete] = useState(false);

  const refresh = useCallback(async () => {
    const reads = Promise.all([
      getCamera().then(
        () => true,
        () => false,
      ),
      expoLocationApi.getForegroundPermissionsAsync().then(
        (permission) => {
          setLocation({ granted: permission.status === "granted", canAskAgain: permission.canAskAgain });
          return true;
        },
        () => false,
      ),
    ]).then((results) => results.every(Boolean));
    const complete = await Promise.race([reads, wait(PERMISSIONS_READ_TIMEOUT_MS).then(() => false)]);
    setReadIncomplete(!complete);
  }, [getCamera]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const request = useCallback(async () => {
    if (!camera?.granted && camera?.canAskAgain !== false) {
      await requestCamera().catch(() => null);
    }
    if (locationRequired && !location?.granted && location?.canAskAgain !== false) {
      await expoLocationApi.requestForegroundPermissionsAsync().catch(() => null);
    }
    await refresh();
  }, [camera, location, locationRequired, requestCamera, refresh]);

  const missing = getMissingTabletPermissions({ camera, location, locationRequired, readIncomplete });

  return { camera, missing, request, refresh, requestCamera };
}
