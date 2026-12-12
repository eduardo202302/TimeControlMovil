import { Image } from "expo-image";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { TabletSchoolUser } from "../../utils/tabletPunchApi";
import { formatPersonMeta, getInitials } from "../../utils/tabletPunchRules";
import type { TabletPunchStyles } from "./tabletPunchStyles";

const PHOTO_HOST = "https://timecontrol.wsmax.net:8600";

function photoUri(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return raw.startsWith("http") ? raw : `${PHOTO_HOST}/${raw}`;
}

interface Props {
  person: TabletSchoolUser;
  captureUri?: string;
  compact?: boolean;
  styles: TabletPunchStyles;
}

export default function TabletPersonCard({ person, captureUri, compact = false, styles }: Props) {
  const [failed, setFailed] = useState(0);
  const sources = [photoUri(person.photourl), captureUri].filter((uri): uri is string => !!uri);
  const source = sources[failed];

  return (
    <View style={compact ? styles.personRow : styles.person}>
      <View style={[styles.avatar, compact && styles.avatarSmall]}>
        {source ? (
          <Image
            key={source}
            source={{ uri: source }}
            style={[StyleSheet.absoluteFill, styles.avatarImage]}
            contentFit="cover"
            onError={() => setFailed((n) => n + 1)}
          />
        ) : (
          <Text style={[styles.avatarText, compact && styles.avatarTextSmall]}>
            {getInitials(person.user.fullName)}
          </Text>
        )}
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
