import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CARD_BACKGROUND,
  HEADER_BUTTON_ACTIVE_BACKGROUND,
  HEADER_BUTTON_BACKGROUND,
  HEADER_NAVY,
  HEADER_TEXT,
} from "@/constants/colors";
import { RADIUS_LG, RADIUS_PILL, useResponsive } from "@/constants/responsive";
import { SHADOW_MD } from "@/constants/shadows";
import { useSchoolStore } from "../../../store/useSchoolStore";

const TIME_CONTROL_LOGO = require("../../../assets/images/logos/logopeq.png");
const TIME_CONTROL_LOGO_ASPECT = 652 / 411;

export default function TabletPunchHeader({ onMenu }: { onMenu: () => void }) {
  const { scale, verticalScale, font } = useResponsive();
  const insets = useSafeAreaInsets();
  const styles = useMemo(
    () => createStyles(scale, verticalScale, font, insets.top),
    [scale, verticalScale, font, insets.top],
  );
  const user = useSchoolStore((state) => state.user);
  const school = useSchoolStore((state) => state.school);
  const urlColegio = useSchoolStore((state) => state.urlColegio);
  const activeSchool = user?.user?.schoolUsers?.[0]?.school ?? school;

  return (
    <View style={styles.header}>
      <TouchableOpacity
        onPress={onMenu}
        style={styles.menuBtn}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Menú"
      >
        <Ionicons name="menu" size={scale(24)} color={HEADER_TEXT} />
      </TouchableOpacity>
      {activeSchool?.logo ? (
        <Image
          source={{ uri: `${urlColegio}/${activeSchool.logo}` }}
          style={styles.companyLogo}
          resizeMode="contain"
        />
      ) : (
        <View style={[styles.companyLogo, styles.companyLogoFallback]}>
          <Ionicons name="business-outline" size={scale(22)} color={HEADER_TEXT} />
        </View>
      )}
      <Text style={styles.companyName} numberOfLines={1}>
        {activeSchool?.name ?? ""}
      </Text>
      <Text style={styles.title} numberOfLines={1}>
        Reconocimiento Facial
      </Text>
      <View style={styles.brandPill}>
        <Image source={TIME_CONTROL_LOGO} style={styles.brandLogo} resizeMode="contain" />
      </View>
    </View>
  );
}

function createStyles(
  scale: (size: number) => number,
  verticalScale: (size: number) => number,
  font: (size: number) => number,
  insetTop: number,
) {
  const brandHeight = scale(34);
  return StyleSheet.create({
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: scale(16),
      paddingHorizontal: scale(24),
      paddingTop: insetTop + verticalScale(13),
      paddingBottom: verticalScale(13),
      backgroundColor: HEADER_NAVY,
      ...SHADOW_MD,
      shadowColor: HEADER_NAVY,
      zIndex: 1,
    },
    menuBtn: {
      width: scale(46),
      height: scale(46),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: RADIUS_LG,
      backgroundColor: HEADER_BUTTON_BACKGROUND,
    },
    companyLogo: {
      width: scale(44),
      height: scale(44),
      borderRadius: RADIUS_LG,
      backgroundColor: CARD_BACKGROUND,
    },
    companyLogoFallback: {
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: HEADER_BUTTON_ACTIVE_BACKGROUND,
    },
    companyName: { flexShrink: 1, fontSize: font(20), fontWeight: "700", color: HEADER_TEXT },
    title: {
      flex: 1,
      textAlign: "center",
      fontSize: font(22),
      fontWeight: "700",
      color: HEADER_TEXT,
    },
    brandPill: {
      paddingHorizontal: scale(14),
      paddingVertical: verticalScale(6),
      borderRadius: RADIUS_PILL,
      backgroundColor: CARD_BACKGROUND,
    },
    brandLogo: { height: brandHeight, width: brandHeight * TIME_CONTROL_LOGO_ASPECT },
  });
}
