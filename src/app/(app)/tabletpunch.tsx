import { useKeepAwake } from "expo-keep-awake";
import { useFocusEffect } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import React, { useCallback } from "react";
import { useWindowDimensions } from "react-native";
import TabletPunchView from "../../components/tabletpunch/TabletPunchView";
import { isTabletScreen } from "../../utils/tabletPunchRules";

export default function TabletPunchScreen() {
  useKeepAwake();
  const { width, height } = useWindowDimensions();
  const lockOrientation = isTabletScreen(width, height);
  useFocusEffect(
    useCallback(() => {
      if (!lockOrientation) return;
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE_RIGHT).catch(() => {});
      return () => {
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      };
    }, [lockOrientation]),
  );
  return <TabletPunchView />;
}
