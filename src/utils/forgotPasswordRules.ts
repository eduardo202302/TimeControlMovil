/**
 * Reglas puras del flujo "Olvidé contraseña" (forgotPassword.tsx), sin red ni
 * react-native, para poder testearlas en node.
 *
 * Contrato del backend (face-class-api, Authentication/handlers.js):
 *   - POST /authentication/forgotpassword { userName } — userName puede ser
 *     usuario, email, teléfono o PIN de 6 dígitos (utils.getUserType).
 *       · PIN → success true y el token de cambio en `data` (string), sin
 *         correo: se salta la verificación del PIN (igual que el webapp).
 *       · usuario/email/teléfono → success true, `data` = {} y un PIN nuevo
 *         enviado al correo del usuario.
 *   - POST /authentication/verifypin { pin } → success true y token en `data`.
 *   - Cualquier error → success false; `message` puede no ser string (el
 *     catch del backend manda el objeto Error, que llega serializado como {}).
 */

/** Texto cuando el backend no manda un mensaje legible. */
export const RECOVERY_FALLBACK_MESSAGE =
  "No se pudo enviar el PIN. Contacta al administrador.";

/** Aviso al pasar al paso del PIN (el backend lo envió por correo). */
export const PIN_SENT_MESSAGE = "Te enviamos un PIN a tu correo.";

/** Forma (sin garantías) de las respuestas de recuperación. */
export interface RecoveryResponse {
  success?: unknown;
  message?: unknown;
  data?: unknown;
}

export type ForgotPasswordDecision =
  /** El identificador era un PIN: ya hay token, directo a nueva contraseña. */
  | { step: 3; resetToken: string }
  /** Se envió un PIN por correo: pedirlo. */
  | { step: 2; message: string }
  /** Falló: se queda en el paso 1 con el error. */
  | { step: 1; error: string };

/**
 * Mensaje mostrable: el `message` del backend si es un string con contenido;
 * si no (objeto, null, vacío), el texto de respaldo. Nunca devuelve un objeto,
 * así que es seguro dentro de un <Text>.
 */
export function resolveRecoveryMessage(message: unknown): string {
  return typeof message === "string" && message.trim() !== ""
    ? message
    : RECOVERY_FALLBACK_MESSAGE;
}

/**
 * Token de cambio de contraseña de una respuesta exitosa: `data` cuando es un
 * string no vacío. En cualquier otro caso (fallo, `data` = {}, null) → null.
 */
export function extractResetToken(
  response: RecoveryResponse | null | undefined,
): string | null {
  if (!response || response.success !== true) return null;
  const { data } = response;
  return typeof data === "string" && data.trim() !== "" ? data : null;
}

/** Paso siguiente tras POST /authentication/forgotpassword. */
export function resolveForgotPasswordStep(
  response: RecoveryResponse | null | undefined,
): ForgotPasswordDecision {
  if (!response || response.success !== true) {
    return { step: 1, error: resolveRecoveryMessage(response?.message) };
  }
  const resetToken = extractResetToken(response);
  if (resetToken) return { step: 3, resetToken };
  return { step: 2, message: PIN_SENT_MESSAGE };
}
