const { AndroidConfig, withStringsXml } = require("expo/config-plugins");

/**
 * Textos en español del detector de liveness de Amplify (Android).
 *
 * La librería com.amplifyframework.ui:liveness solo trae res/values en
 * inglés. Un recurso con el mismo nombre en la app tiene prioridad sobre el
 * de la librería al fusionar recursos, así que basta con declararlos en
 * res/values/strings.xml: sin bifurcar la librería y sin depender del idioma
 * del equipo. Las claves son las de liveness 1.10.0 (res/values/values.xml del
 * AAR); si una versión nueva agrega claves, esas quedan en inglés hasta
 * sumarlas aquí.
 *
 * Con disableStartView la pantalla de inicio y el aviso de fotosensibilidad no
 * se muestran, pero se traducen igual por si se reactivan.
 */
const LIVENESS_STRINGS = {
  amplify_ui_liveness_challenge_a11y_cancel_content_description: "Cancelar verificación",
  amplify_ui_liveness_challenge_connecting: "Conectando…",
  amplify_ui_liveness_challenge_instruction_hold_face_during_freshness: "No te muevas",
  amplify_ui_liveness_challenge_instruction_move_face: "Coloca tu rostro frente a la cámara",
  amplify_ui_liveness_challenge_instruction_move_face_closer: "Acércate un poco",
  amplify_ui_liveness_challenge_instruction_move_face_further: "Aléjate un poco",
  amplify_ui_liveness_challenge_instruction_multiple_faces_detected:
    "Solo una persona frente a la cámara",
  amplify_ui_liveness_challenge_recording_indicator_label: "REC",
  amplify_ui_liveness_challenge_verifying: "Verificando…",
  amplify_ui_liveness_get_ready_a11y_photosensitivity_icon_content_description:
    "Información sobre fotosensibilidad",
  amplify_ui_liveness_get_ready_begin_check: "Iniciar verificación",
  amplify_ui_liveness_get_ready_center_face_label: "Centra tu rostro",
  amplify_ui_liveness_get_ready_photosensitivity_description:
    "La pantalla cambiará de color durante la verificación. Ten precaución si eres fotosensible.",
  amplify_ui_liveness_get_ready_photosensitivity_dialog_description:
    "Algunas personas pueden sufrir convulsiones epilépticas con luces de colores. Ten precaución si tú o alguien de tu familia tiene epilepsia.",
  amplify_ui_liveness_get_ready_photosensitivity_dialog_dismiss: "Entendido",
  amplify_ui_liveness_get_ready_photosensitivity_dialog_title: "Advertencia de fotosensibilidad",
  amplify_ui_liveness_get_ready_photosensitivity_title: "Aviso de fotosensibilidad",
};

/** aapt trata ' y " como especiales en <string>; se escapan por si un texto los usa. */
function escapeAndroidString(value) {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/"/g, '\\"');
}

const STRING_ITEMS = Object.entries(LIVENESS_STRINGS).map(([name, value]) =>
  AndroidConfig.Resources.buildResourceItem({ name, value: escapeAndroidString(value) }),
);

function withLivenessStrings(config) {
  return withStringsXml(config, (config) => {
    config.modResults = AndroidConfig.Strings.setStringItem(STRING_ITEMS, config.modResults);
    return config;
  });
}

module.exports = withLivenessStrings;
module.exports.LIVENESS_STRINGS = LIVENESS_STRINGS;
