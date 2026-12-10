import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import type { TabletSchoolUser } from "@/constants/tabletPunchMock";
import type { Tag } from "../../utils/punchRules";
import TabletPersonCard from "./TabletPersonCard";
import type { TabletPunchStyles } from "./tabletPunchStyles";

interface Props {
  person: TabletSchoolUser;
  tags: Tag[];
  onPick: (tag: Tag) => void;
  styles: TabletPunchStyles;
}

export default function TabletReasonPicker({ person, tags, onPick, styles }: Props) {
  const rows: Tag[][] = [];
  for (let i = 0; i < tags.length; i += 2) rows.push(tags.slice(i, i + 2));

  return (
    <View style={styles.reason}>
      <TabletPersonCard person={person} compact styles={styles} />
      <Text style={styles.reasonTitle}>Elige el motivo del Break</Text>
      <View style={styles.reasonGrid}>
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
      </View>
    </View>
  );
}
