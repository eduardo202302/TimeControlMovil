import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ScrollView, Text, View } from "react-native";
import { PRIMARY_COLOR } from "@/constants/colors";
import { useResponsive } from "@/constants/responsive";
import { getStatusColor } from "../../utils/punchRules";
import { getStatusTint, type TabletHistoryRow } from "../../utils/tabletPunchRules";
import type { TabletPunchStyles } from "./tabletPunchStyles";

interface Props {
  rows: TabletHistoryRow[];
  onScrollBeginDrag: () => void;
  styles: TabletPunchStyles;
}

export default function TabletDayHistory({ rows, onScrollBeginDrag, styles }: Props) {
  const { scale } = useResponsive();
  if (rows.length === 0) return null;

  return (
    <View style={styles.history}>
      <View style={styles.historyHead}>
        <Ionicons name="time-outline" size={scale(20)} color={PRIMARY_COLOR} />
        <Text style={styles.historyTitle}>Historial del día</Text>
        <Text style={styles.historyHint}>Desliza para ver más</Text>
      </View>
      <ScrollView style={styles.historyScroll} onScrollBeginDrag={onScrollBeginDrag}>
        <View style={styles.historyList}>
          {rows.map((row) => (
            <View key={row.key} style={[styles.historyRow, row.isNew && styles.historyRowNew]}>
              <Text style={styles.historyLabel}>{row.label}</Text>
              <Text style={styles.historyTime}>{row.time}</Text>
              <View style={[styles.historyChip, { backgroundColor: getStatusTint(row.status) }]}>
                <Text style={[styles.historyChipText, { color: getStatusColor(row.status) }]}>
                  {row.status}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
