import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { TEXT_MUTED } from "@/constants/colors";
import { useResponsive } from "@/constants/responsive";
import { mockIdentifyByFace } from "@/constants/tabletPunchMock";
import type { EmployeeOption } from "../../utils/adminPunchRules";
import {
  cancelRecognition,
  canStartRecognition,
  getTabletPunchLayout,
  INITIAL_TABLET_PUNCH_FLOW,
  resetFlow,
  resolveRecognition,
  ROTATE_TABLET_MESSAGE,
  startRecognition,
  UNSUPPORTED_DEVICE_MESSAGE,
} from "../../utils/tabletPunchRules";
import TabletCameraPane from "./TabletCameraPane";
import TabletClockCard from "./TabletClockCard";
import TabletStatusCard from "./TabletStatusCard";
import { createTabletPunchStyles } from "./tabletPunchStyles";

export default function TabletPunchView() {
  const { width, height, scale, verticalScale, font } = useResponsive();
  const styles = useMemo(
    () => createTabletPunchStyles(scale, verticalScale, font),
    [scale, verticalScale, font],
  );
  const layout = getTabletPunchLayout(width, height);

  const [flow, setFlow] = useState(INITIAL_TABLET_PUNCH_FLOW);
  const [employee, setEmployee] = useState<EmployeeOption | null>(null);
  const [punchedAt, setPunchedAt] = useState<Date | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const handleStart = useCallback(async () => {
    if (!canStartRecognition(flow) || abortRef.current) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setFlow(startRecognition);
    const found = await mockIdentifyByFace(controller.signal);
    if (controller.signal.aborted) return;
    abortRef.current = null;
    setEmployee(found);
    setPunchedAt(found ? new Date() : null);
    setFlow((current) => resolveRecognition(current, found !== null));
  }, [flow]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setFlow(cancelRecognition);
  }, []);

  const handleReset = useCallback(() => {
    setFlow(resetFlow);
    setEmployee(null);
    setPunchedAt(null);
  }, []);

  if (layout !== "landscape") {
    const unsupported = layout === "unsupported";
    return (
      <View style={[styles.screen, styles.unavailable]}>
        <Ionicons
          name={unsupported ? "phone-portrait-outline" : "tablet-landscape-outline"}
          size={48}
          color={TEXT_MUTED}
        />
        <Text style={styles.unavailableText}>
          {unsupported ? UNSUPPORTED_DEVICE_MESSAGE : ROTATE_TABLET_MESSAGE}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.screen, styles.row]}>
      <TabletCameraPane state={flow.state} styles={styles} />
      <View style={styles.panel}>
        <TabletClockCard styles={styles} />
        <TabletStatusCard
          flow={flow}
          employee={employee}
          punchedAt={punchedAt}
          onStart={handleStart}
          onCancel={handleCancel}
          onReset={handleReset}
          styles={styles}
        />
      </View>
    </View>
  );
}
