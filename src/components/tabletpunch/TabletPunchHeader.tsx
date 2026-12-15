import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CARD_BACKGROUND,
  HEADER_BUTTON_ACTIVE_BACKGROUND,
  HEADER_NAVY,
  HEADER_TEXT,
} from "@/constants/colors";
import { RADIUS_LG, RADIUS_PILL, useResponsive } from "@/constants/responsive";
import { KIOSK_EXIT_HOLD_MS } from "../../utils/tabletPunchRules";
import { SHADOW_MD } from "@/constants/shadows";
import { useSchoolStore } from "../../../store/useSchoolStore";

const TIME_CONTROL_LOGO = require("../../../assets/images/logos/logopeq.png");
const TIME_CONTROL_LOGO_ASPECT = 652 / 411;

export default function TabletPunchHeader({ onExit }: { onExit: () => void }) {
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

  const confirmExit = () =>
    Alert.alert("Salir de la tableta", "Se cerrará la sesión en este dispositivo.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Cerrar sesión", style: "destructive", onPress: onExit },
    ]);

  return (
    <View style={styles.header}>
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
      <Pressable
        style={styles.brandPill}
        delayLongPress={KIOSK_EXIT_HOLD_MS}
        onLongPress={confirmExit}
        accessible={false}
      >
        <Image source={TIME_CONTROL_LOGO} style={styles.brandLogo} resizeMode="contain" />
      </Pressable>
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
