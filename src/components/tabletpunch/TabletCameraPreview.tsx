import { CameraView } from "expo-camera";
import React from "react";
import { StyleSheet, View } from "react-native";
import type { TabletPunchStyles } from "./tabletPunchStyles";

interface Props {
  onReady: () => void;
  onMountError: () => void;
  styles: TabletPunchStyles;
}

/**
 * Vista previa de la cámara frontal (solo __DEV__) dentro del óvalo punteado
 * de espera. Solo previsualiza: no toma fotos ni graba. La cámara frontal se
 * ve espejada de forma nativa (PreviewView de CameraX / AVCapture), igual que
 * en el detector; el prop `mirror` de expo-camera solo afecta capturas.
 *
 * pointerEvents="none" deja el toque al Pressable del panel. Al desmontarse,
 * expo-camera hace unbindAll() sobre el ProcessCameraProvider compartido con
 * Amplify: quien la desmonta debe esperar CAMERA_RELEASE_MS antes de montar
 * el detector (ver TabletPunchView).
 */
export default function TabletCameraPreview({ onReady, onMountError, styles }: Props) {
  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="front"
          mode="picture"
          animateShutter={false}
          onCameraReady={onReady}
          onMountError={onMountError}
        />
      </View>
      <View style={styles.previewMask} pointerEvents="none">
        <View style={[styles.oval, styles.ovalIdle, styles.ovalInPreview]} />
      </View>
    </>
  );
}
