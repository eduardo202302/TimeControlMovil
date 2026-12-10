import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, Text, TouchableOpacity, View, type StyleProp, type TextStyle } from "react-native";
import { HEADER_TEXT, ONLINE_DOT } from "@/constants/colors";
import { useResponsive } from "@/constants/responsive";
import type { Tag } from "../../utils/punchRules";
import {
  hasFailedAttempt,
  type TabletPunchFlow,
  type TabletPunchSession,
} from "../../utils/tabletPunchRules";
import TabletAutoReturn from "./TabletAutoReturn";
import TabletPersonCard from "./TabletPersonCard";
import TabletReasonPicker from "./TabletReasonPicker";
import type { TabletPunchStyles } from "./tabletPunchStyles";

interface Props {
  flow: TabletPunchFlow;
  session: TabletPunchSession | null;
  tags: Tag[];
  countdownKey: number;
  onStart: () => void;
  onCancel: () => void;
  onPickReason: (tag: Tag) => void;
  onAutoReturn: () => void;
  styles: TabletPunchStyles;
}

export default function TabletCameraPane({
  flow,
  session,
  tags,
  countdownKey,
  onStart,
  onCancel,
  onPickReason,
  onAutoReturn,
  styles,
}: Props) {
  const { scale } = useResponsive();
  const { state } = flow;
  const isIdle = state === "idle";
  const recognized = state === "registered" || state === "noAction";

  const ovalStyle =
    state === "recognizing"
      ? styles.ovalRecognizing
      : state === "blocked"
        ? styles.ovalBlocked
        : hasFailedAttempt(flow)
          ? styles.ovalFailed
          : styles.ovalIdle;

  const cancelButton = (
    <TouchableOpacity
      style={styles.bandButton}
      onPress={onCancel}
      activeOpacity={0.85}
      accessibilityRole="button"
    >
      <Text style={styles.bandButtonText}>Cancelar</Text>
    </TouchableOpacity>
  );

  const bandText = (title: string, subtitle: string, subtitleStyle?: StyleProp<TextStyle>) => (
    <View style={styles.bandText}>
      <Text style={styles.bandTitle}>{title}</Text>
      <Text style={[styles.bandSubtitle, subtitleStyle]}>{subtitle}</Text>
    </View>
  );

  return (
    <Pressable
      style={styles.camera}
      onPress={onStart}
      disabled={!isIdle}
      accessible={isIdle}
      accessibilityRole={isIdle ? "button" : undefined}
      accessibilityLabel={isIdle ? "Registrar Acceso" : undefined}
    >
      <View style={styles.cameraChip}>
        <Ionicons name="camera-outline" size={scale(16)} color={ONLINE_DOT} />
        <Text style={styles.cameraChipText}>Cámara frontal</Text>
      </View>

      {state === "reason" && session ? (
        <TabletReasonPicker person={session.person} tags={tags} onPick={onPickReason} styles={styles} />
      ) : recognized && session ? (
        <TabletPersonCard person={session.person} styles={styles} />
      ) : (
        <View style={[styles.oval, ovalStyle]}>
          <View style={styles.head} />
          <View style={styles.shoulders} />
        </View>
      )}

      {isIdle && (
        <View style={[styles.band, styles.bandIdle]}>
          <Ionicons name="hand-left-outline" size={scale(34)} color={HEADER_TEXT} />
          {bandText(
            "Toca la imagen para Registrar Acceso",
            "Mira de frente a la cámara",
            styles.bandSubtitleIdle,
          )}
        </View>
      )}
      {state === "recognizing" && (
        <View style={styles.band}>
          {bandText(
            "Mantén el rostro dentro del óvalo",
            "La pantalla cambiará de color unos segundos",
            styles.bandSubtitleRecognizing,
          )}
          {cancelButton}
        </View>
      )}
      {state === "reason" && (
        <View style={styles.band}>
          <Text style={styles.bandLine}>Toca un motivo para registrar tu Break</Text>
          {cancelButton}
        </View>
      )}
      {recognized && (
        <View style={styles.band}>
          <Ionicons name="checkmark-circle-outline" size={scale(30)} color={ONLINE_DOT} />
          {bandText("Rostro reconocido", "Toca la pantalla para volver al inicio")}
          <TabletAutoReturn key={countdownKey} onDone={onAutoReturn} style={styles.bandCount} />
        </View>
      )}
      {state === "blocked" && (
        <View style={[styles.band, styles.bandBlocked]}>
          <Ionicons name="alert-circle-outline" size={scale(30)} color={HEADER_TEXT} />
          {bandText(
            "No pudimos validar tu identidad",
            "Toca la pantalla para volver al inicio",
            styles.bandSubtitleBlocked,
          )}
          <TabletAutoReturn key={countdownKey} onDone={onAutoReturn} />
        </View>
      )}
    </Pressable>
  );
}
