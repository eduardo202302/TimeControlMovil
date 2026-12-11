import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type TextStyle,
} from "react-native";
import { HEADER_TEXT, ONLINE_DOT } from "@/constants/colors";
import { useResponsive } from "@/constants/responsive";
import type { Tag } from "../../utils/punchRules";
import {
  hasFailedAttempt,
  type TabletIdleBand,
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
  /**
   * Detector de liveness montado (solo __DEV__). Ocupa todo el panel en lugar
   * de la silueta; mientras está, no se pinta nada encima para no tapar el
   * óvalo ni el reto de luz.
   */
  liveDetector?: React.ReactNode;
  /**
   * Vista previa de la cámara en idle (solo __DEV__, subestado "preview").
   * Reemplaza la silueta; el óvalo punteado lo pinta la propia vista previa.
   */
  cameraPreview?: React.ReactNode;
  /** Textos de la banda de idle según el subestado (getIdleBand). */
  idleBand: TabletIdleBand;
  /**
   * Captura real (solo __DEV__): el Cancelar está en la tarjeta derecha, así
   * que en recognizing no se pinta la banda con su propio Cancelar.
   */
  cancelInCard?: boolean;
  /**
   * Foto de la captura para mostrar dentro del óvalo mientras se identifica,
   * cuando el backend la mande. Hoy siempre undefined (se ve la silueta).
   */
  capturedImageUri?: string;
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
  liveDetector,
  cameraPreview,
  idleBand,
  cancelInCard = false,
  capturedImageUri,
  styles,
}: Props) {
  const { scale } = useResponsive();
  const { state } = flow;
  const live = liveDetector != null;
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

  const bandText = (
    title: string,
    subtitle: string | null,
    subtitleStyle?: StyleProp<TextStyle>,
  ) => (
    <View style={styles.bandText}>
      <Text style={styles.bandTitle}>{title}</Text>
      {subtitle != null && <Text style={[styles.bandSubtitle, subtitleStyle]}>{subtitle}</Text>}
    </View>
  );

  return (
    <Pressable
      style={styles.camera}
      onPress={onStart}
      disabled={!isIdle}
      accessible={isIdle}
      accessibilityRole={isIdle ? "button" : undefined}
      accessibilityLabel={isIdle ? idleBand.a11yLabel : undefined}
    >
      {!live && (
        <View style={styles.cameraChip}>
          <Ionicons name="camera-outline" size={scale(16)} color={ONLINE_DOT} />
          <Text style={styles.cameraChipText}>Cámara frontal</Text>
        </View>
      )}

      {live ? (
        liveDetector
      ) : isIdle && cameraPreview != null ? (
        cameraPreview
      ) : state === "reason" && session ? (
        <TabletReasonPicker person={session.person} tags={tags} onPick={onPickReason} styles={styles} />
      ) : recognized && session ? (
        <TabletPersonCard person={session.person} styles={styles} />
      ) : (
        <View style={[styles.oval, ovalStyle]}>
          {state === "recognizing" && capturedImageUri ? (
            <Image
              source={{ uri: capturedImageUri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              accessibilityLabel="Captura del rostro"
            />
          ) : (
            <>
              <View style={styles.head} />
              <View style={styles.shoulders} />
            </>
          )}
        </View>
      )}

      {isIdle && (
        <View style={[styles.band, styles.bandIdle]}>
          <Ionicons name="hand-left-outline" size={scale(34)} color={HEADER_TEXT} />
          {bandText(idleBand.title, idleBand.subtitle, styles.bandSubtitleIdle)}
        </View>
      )}
      {state === "recognizing" && !live && !cancelInCard && (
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
