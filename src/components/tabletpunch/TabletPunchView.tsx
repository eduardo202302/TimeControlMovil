import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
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
  canReturnToIdle,
  canStartRecognition,
  getTabletPunchLayout,
  INITIAL_TABLET_PUNCH_MACHINE,
  isTabletPunchRejected,
  reduceTabletPunch,
  resolveTabletAction,
  ROTATE_TABLET_MESSAGE,
  UNSUPPORTED_DEVICE_MESSAGE,
  type TabletAction,
} from "../../utils/tabletPunchRules";
import TabletCameraPane from "./TabletCameraPane";
import TabletClockCard from "./TabletClockCard";
import TabletStatusCard from "./TabletStatusCard";
import { createTabletPunchStyles } from "./tabletPunchStyles";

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

  const stopPending = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    pendingRef.current = null;
  }, []);

  useEffect(() => stopPending, [stopPending]);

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

  const handleStart = useCallback(async () => {
    if (!canStartRecognition(flow) || abortRef.current) return;
    const controller = new AbortController();
    abortRef.current = controller;
    dispatch({ type: "start" });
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
  }, [flow, todayHoliday, submitPunch]);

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
        styles={styles}
      />
      <View style={styles.panel}>
        <TabletClockCard styles={styles} />
        <TabletStatusCard
          flow={flow}
          session={session}
          onHistoryScroll={restartCountdown}
          styles={styles}
        />
      </View>
    </Pressable>
  );
}
