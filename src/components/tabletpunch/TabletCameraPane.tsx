import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Text, View } from "react-native";
import {
  DANGER_TINT_BORDER,
  ON_PRIMARY_MUTED,
  ONLINE_DOT,
  PRIMARY_TINT_BORDER,
} from "@/constants/colors";
import { MOCK_PROFILE_MOVES } from "@/constants/tabletPunchMock";
import type { TabletPunchState } from "../../utils/tabletPunchRules";
import type { TabletPunchStyles } from "./tabletPunchStyles";

const BAND: Record<
  TabletPunchState,
  { icon: keyof typeof Ionicons.glyphMap; color: string; text: string }
> = {
  idle: {
    icon: "scan-outline",
    color: PRIMARY_TINT_BORDER,
    text: "Toca «Iniciar reconocimiento» y mira a la cámara",
  },
  recognizing: {
    icon: "arrow-back-outline",
    color: PRIMARY_TINT_BORDER,
    text: MOCK_PROFILE_MOVES.instruction,
  },
  registered: { icon: "checkmark-circle-outline", color: ONLINE_DOT, text: "Rostro reconocido" },
  blocked: {
    icon: "alert-circle-outline",
    color: DANGER_TINT_BORDER,
    text: "No se pudo reconocer tu rostro",
  },
};

interface Props {
  state: TabletPunchState;
  styles: TabletPunchStyles;
}

export default function TabletCameraPane({ state, styles }: Props) {
  const ovalStyle = {
    idle: styles.ovalIdle,
    recognizing: styles.ovalRecognizing,
    registered: styles.ovalRegistered,
    blocked: styles.ovalBlocked,
  }[state];
  const band = BAND[state];

  return (
    <View style={styles.camera}>
      <View style={styles.cameraChip}>
        <Ionicons name="camera-outline" size={16} color={ON_PRIMARY_MUTED} />
        <Text style={styles.cameraChipText}>Cámara frontal</Text>
      </View>
      <View style={[styles.oval, ovalStyle]}>
        <View style={styles.head} />
        <View style={styles.shoulders} />
      </View>
      <View style={styles.cameraBand}>
        <Ionicons name={band.icon} size={32} color={band.color} />
        <Text style={styles.cameraBandText}>{band.text}</Text>
        {state === "recognizing" && (
          <View style={styles.cameraBandPill}>
            <Text style={styles.cameraBandPillText}>
              {`Movimiento ${MOCK_PROFILE_MOVES.done} de ${MOCK_PROFILE_MOVES.total}`}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}
