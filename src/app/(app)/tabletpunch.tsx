import { useKeepAwake } from "expo-keep-awake";
import { useFocusEffect } from "expo-router";
import React, { useCallback } from "react";
import TabletPunchView from "../../components/tabletpunch/TabletPunchView";
import { DEVICE_ORIENTATION_LOCK, requestOrientation } from "../../utils/appOrientation";
import { getTabletPunchOrientation } from "../../utils/tabletPunchRules";

const KIOSK_ORIENTATION = getTabletPunchOrientation(DEVICE_ORIENTATION_LOCK);

export default function TabletPunchScreen() {
  useKeepAwake();
  useFocusEffect(
    useCallback(() => {
      if (!KIOSK_ORIENTATION) return;
      requestOrientation(KIOSK_ORIENTATION, "tabletpunch: foco");
      return () => requestOrientation(DEVICE_ORIENTATION_LOCK, "tabletpunch: salida");
    }, []),
  );
  return <TabletPunchView />;
}
