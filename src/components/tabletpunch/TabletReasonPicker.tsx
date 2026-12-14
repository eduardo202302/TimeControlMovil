import React from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import type { TabletSchoolUser } from "../../utils/tabletPunchApi";
import type { Tag } from "../../utils/punchRules";
import { getReasonRows } from "../../utils/tabletPunchRules";
import TabletPersonCard from "./TabletPersonCard";
import type { TabletPunchStyles } from "./tabletPunchStyles";

interface Props {
  person: TabletSchoolUser;
  tags: Tag[];
  onPick: (tag: Tag) => void;
  styles: TabletPunchStyles;
}

export default function TabletReasonPicker({ person, tags, onPick, styles }: Props) {
  const rows = getReasonRows(tags);

  return (
    <View style={styles.reason}>
      <TabletPersonCard person={person} compact styles={styles} />
      <Text style={styles.reasonTitle}>Elige el motivo del Break</Text>
      {/* Ocupa lo que queda sobre la banda; con muchos motivos se desplaza. */}
      <ScrollView
        style={styles.reasonScroll}
        contentContainerStyle={styles.reasonGrid}
        persistentScrollbar
      >
        {rows.map((row) => (
          <View key={row[0].id} style={styles.reasonRow}>
            {row.map((tag) => (
              <TouchableOpacity
                key={tag.id}
                style={styles.reasonButton}
                onPress={() => onPick(tag)}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                <Text style={styles.reasonButtonText}>{tag.name}</Text>
              </TouchableOpacity>
            ))}
            {row.length === 1 && <View style={styles.reasonSpacer} />}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
