import React from "react";
import { Text, View } from "react-native";
import { useNowMs } from "../tasker/useNowMs";
import { formatRDClock, formatRDLongDate } from "../../utils/tabletPunchRules";
import type { TabletPunchStyles } from "./tabletPunchStyles";

export default function TabletClockCard({ styles }: { styles: TabletPunchStyles }) {
  const now = new Date(useNowMs(true));
  const { time, period } = formatRDClock(now);

  return (
    <View style={styles.clockCard}>
      <View style={styles.timeRow}>
        <Text style={styles.clockTime}>{time}</Text>
        <Text style={styles.clockPeriod}>{period}</Text>
      </View>
      <View style={styles.clockInfo}>
        <Text style={styles.clockLabel}>Hora actual</Text>
        <Text style={styles.clockDate}>{formatRDLongDate(now)}</Text>
      </View>
    </View>
  );
}
