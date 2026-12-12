import type { CameraView } from "expo-camera";
import * as FileSystemLegacy from "expo-file-system/legacy";
import { FRAME_CAPTURE_TIMEOUT_MS } from "../../utils/tabletPunchRules";

/**
 * Cuadro congelado de la vista previa (solo __DEV__) para tapar el paso a
 * Amplify. Privacidad: el archivo solo vive en el caché de la app mientras se
 * muestra; no se sube, no se loguea y se borra al quitarlo, al cancelar y al
 * desmontar la pantalla. Los errores se tragan sin registrar la ruta.
 */
export function deleteFrame(uri: string | null | undefined): void {
  if (!uri) return;
  FileSystemLegacy.deleteAsync(uri, { idempotent: true }).catch(() => {});
}

/**
 * Toma un cuadro de baja calidad sin sonido ni procesamiento. Devuelve null si
 * falla o tarda más de FRAME_CAPTURE_TIMEOUT_MS; si llega tarde, se borra.
 */
export function takeFrame(camera: CameraView | null): Promise<string | null> {
  if (!camera) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      resolve(null);
    }, FRAME_CAPTURE_TIMEOUT_MS);
    camera
      .takePictureAsync({
        quality: 0.3,
        shutterSound: false,
        skipProcessing: true,
        exif: false,
        base64: false,
      })
      .then(
        (picture) => {
          const uri = picture?.uri ?? null;
          if (settled) {
            deleteFrame(uri);
            return;
          }
          settled = true;
          clearTimeout(timer);
          resolve(uri);
        },
        () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(null);
        },
      );
  });
}
