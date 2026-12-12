import { Image } from "expo-image";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Animated, StyleSheet, View } from "react-native";
import { HEADER_TEXT } from "@/constants/colors";
import { FRAME_FADE_MS } from "../../utils/tabletPunchRules";
import type { TabletPunchStyles } from "./tabletPunchStyles";

interface Props {
  /** Cuadro tomado de la vista previa; null si no se pudo tomar. */
  uri: string | null;
  /** El detector ya está montado encima: desvanecer y avisar al terminar. */
  fading: boolean;
  onFaded: () => void;
  styles: TabletPunchStyles;
}

/**
 * Capa entre la vista previa y el detector (solo __DEV__): el último cuadro de
 * la vista previa dentro del óvalo, espejado igual que la vista previa (la foto
 * de la cámara frontal llega sin espejar), con una capa oscura suave. Sin
 * cuadro, un spinner sobre el panel azul: nunca la silueta. El detector se
 * monta encima (su X y su REC no quedan tapados) y esta capa se desvanece
 * debajo. cachePolicy="none": expo-image no guarda el cuadro.
 */
export default function TabletFrozenFrame({ uri, fading, onFaded, styles }: Props) {
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!fading) return;
    const fade = Animated.timing(opacity, {
      toValue: 0,
      duration: FRAME_FADE_MS,
      useNativeDriver: true,
    });
    fade.start(({ finished }) => {
      if (finished) onFaded();
    });
    return () => fade.stop();
  }, [fading, opacity, onFaded]);

  return (
    <Animated.View style={[styles.frozenFrame, { opacity }]} pointerEvents="none">
      {uri ? (
        <>
          <Image
            source={{ uri }}
            style={[StyleSheet.absoluteFill, styles.frozenFrameImage]}
            contentFit="cover"
            cachePolicy="none"
            transition={0}
          />
          <View style={[StyleSheet.absoluteFill, styles.frozenFrameDim]} />
          <View style={styles.previewMask}>
            <View style={[styles.oval, styles.ovalIdle, styles.ovalInPreview]} />
          </View>
        </>
      ) : (
        <ActivityIndicator size="large" color={HEADER_TEXT} />
      )}
    </Animated.View>
  );
}
