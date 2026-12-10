import React from "react";
import { Text, View } from "react-native";
import type { TabletSchoolUser } from "@/constants/tabletPunchMock";
import { formatPersonMeta, getInitials } from "../../utils/tabletPunchRules";
import type { TabletPunchStyles } from "./tabletPunchStyles";

interface Props {
  person: TabletSchoolUser;
  compact?: boolean;
  styles: TabletPunchStyles;
}

export default function TabletPersonCard({ person, compact = false, styles }: Props) {
  return (
    <View style={compact ? styles.personRow : styles.person}>
      <View style={[styles.avatar, compact && styles.avatarSmall]}>
        <Text style={[styles.avatarText, compact && styles.avatarTextSmall]}>
          {getInitials(person.user.fullName)}
        </Text>
      </View>
      <View style={compact ? styles.personInfo : styles.personInfoLarge}>
        <Text style={[styles.personName, compact && styles.personNameSmall]}>
          {person.user.fullName}
        </Text>
        <Text style={[styles.personMeta, compact && styles.personMetaSmall]}>
          {formatPersonMeta(person)}
        </Text>
      </View>
    </View>
  );
}
