import { StyleSheet } from "react-native";
import {
  APP_BACKGROUND_V2,
  CARD_BACKGROUND,
  CARD_BORDER,
  CARD_BORDER_V2,
  DANGER_TINT_BACKGROUND,
  DANGER_TINT_BORDER,
  ERROR_COLOR,
  ERROR_TEXT,
  ERROR_TINT_BACKGROUND,
  ERROR_TINT_BORDER,
  FIELD_BACKGROUND,
  HEADER_BUTTON_ACTIVE_BACKGROUND,
  HEADER_BUTTON_BACKGROUND,
  FROZEN_FRAME_DIM,
  HEADER_NAVY,
  HEADER_TEXT,
  ON_PRIMARY,
  ON_PRIMARY_MUTED,
  ONLINE_DOT,
  PRIMARY_500,
  PRIMARY_700,
  PRIMARY_COLOR,
  PRIMARY_TINT_50,
  PRIMARY_TINT_BACKGROUND,
  PRIMARY_TINT_BORDER,
  RIBBON_TEXT_MUTED,
  SUCCESS_COLOR,
  SUCCESS_TINT_50,
  SUCCESS_TINT_BACKGROUND,
  SUCCESS_TINT_BORDER,
  SURFACE_SUBTLE,
  TEXT_BODY,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  WARNING_COLOR,
  WARNING_TEXT_STRONG,
  WARNING_TINT_BACKGROUND,
  WARNING_TINT_BORDER,
} from "@/constants/colors";
import { RADIUS_2XL, RADIUS_LG, RADIUS_PILL, RADIUS_XL } from "@/constants/responsive";
import { SHADOW_MD } from "@/constants/shadows";
import { CARD_FORM, FOOTER_BTN_CANCEL, FOOTER_BTN_SAVE } from "@/styles/surfaces";

export const TABLET_PANEL_WIDTH = 480;

const OVAL_WIDTH = 300;
const OVAL_HEIGHT = 380;
const OVAL_OFFSET_Y = 70;
/**
 * Grosor del borde que tapa la vista previa alrededor del óvalo. El borde
 * interior de un borde elíptico es otra elipse (radios − grosor), así que el
 * hueco coincide exactamente con el óvalo punteado; el grosor solo tiene que
 * alcanzar las esquinas del panel de cámara (overflow: hidden recorta el resto).
 */
const PREVIEW_MASK_WIDTH = 1000;
// Banda inferior del panel de cámara. El selector de motivos reserva su alto
// (abajo + relleno + botón Cancelar + separación) para no quedar debajo.
const BAND_INSET = 24;
const BAND_PADDING_Y = 18;
const BAND_BUTTON_HEIGHT = 44;
const REASON_BAND_GAP = 16;
// Botones de motivo del Break: ~60 % del alto anterior (84), nunca por debajo
// del mínimo de toque (48 dp, sin escalar). Separación más corta para que
// quepan más motivos sin scroll.
const REASON_BUTTON_HEIGHT = 50;
const MIN_TOUCH_TARGET_DP = 48;
const REASON_BUTTON_FONT = 17;
const REASON_BUTTON_PADDING_X = 12;
const REASON_GRID_GAP = 12;
const REASON_BUTTON_BORDER = 1;

// Registrado compacto (panel derecho): tarjeta "Hora del ponche" y celdas
// Tipo/Estado/Motivo/Tardanza más bajas, para dejarle alto al historial.
const PUNCH_CARD_PADDING_Y = 10;
const PUNCH_CARD_GAP = 14;
const PUNCH_ICON_SIZE = 42;
const PUNCH_INFO_GAP = 2;
const PUNCH_TIME_FONT = 32;
const PUNCH_PERIOD_FONT = 15;
const GRID_CELL_PADDING_X = 10;
const GRID_CELL_PADDING_Y = 6;
const GRID_CELL_GAP_X = 6;
const GRID_CELL_GAP_Y = 2;
const CELL_PILL_PADDING_Y = 2;

/**
 * Caja común de cada celda de la grilla de motivos (botón y hueco de la fila
 * impar). Con `flex: 1` Yoga reparte el espacio DESPUÉS de sumar relleno y
 * borde, así que el botón salía más ancho que un hueco sin ellos; con la misma
 * caja las dos columnas miden exactamente lo mismo.
 */
function reasonCell(scale: (size: number) => number) {
  return {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    paddingHorizontal: scale(REASON_BUTTON_PADDING_X),
    borderWidth: REASON_BUTTON_BORDER,
  } as const;
}

export function createTabletPunchStyles(
  scale: (size: number) => number,
  verticalScale: (size: number) => number,
  font: (size: number) => number,
) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: APP_BACKGROUND_V2 },
    row: { flexDirection: "row", padding: scale(24), gap: scale(24) },
    panel: { width: scale(TABLET_PANEL_WIDTH), gap: verticalScale(16) },
    unavailable: {
      alignItems: "center",
      justifyContent: "center",
      gap: verticalScale(12),
      padding: scale(32),
    },
    unavailableText: {
      fontSize: font(18),
      fontWeight: "600",
      color: TEXT_SECONDARY,
      textAlign: "center",
    },
    permissionTitle: { fontSize: font(24), fontWeight: "700", color: TEXT_PRIMARY },
    permissionList: { width: scale(420), gap: verticalScale(10) },
    permissionRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: scale(12),
      padding: scale(14),
      borderRadius: RADIUS_LG,
      borderWidth: 1,
      borderColor: CARD_BORDER_V2,
      backgroundColor: CARD_BACKGROUND,
    },
    permissionLabel: { flex: 1, fontSize: font(17), fontWeight: "600", color: TEXT_PRIMARY },
    permissionStatus: { fontSize: font(14), color: ERROR_TEXT },
    permissionActions: { flexDirection: "row", gap: scale(12), marginTop: verticalScale(8) },
    permissionButton: {
      ...FOOTER_BTN_SAVE,
      height: verticalScale(48),
      paddingHorizontal: scale(28),
      alignItems: "center",
      justifyContent: "center",
    },
    permissionButtonText: { fontSize: font(16), fontWeight: "700", color: ON_PRIMARY },
    permissionButtonSecondary: {
      ...FOOTER_BTN_CANCEL,
      height: verticalScale(48),
      paddingHorizontal: scale(28),
      alignItems: "center",
      justifyContent: "center",
    },
    permissionButtonSecondaryText: { fontSize: font(16), fontWeight: "600", color: TEXT_SECONDARY },

    camera: {
      flex: 1,
      backgroundColor: HEADER_NAVY,
      borderRadius: RADIUS_2XL,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
    },
    cameraChip: {
      position: "absolute",
      top: scale(20),
      left: scale(20),
      flexDirection: "row",
      alignItems: "center",
      gap: scale(8),
      paddingHorizontal: scale(14),
      paddingVertical: verticalScale(8),
      borderRadius: RADIUS_PILL,
      backgroundColor: HEADER_BUTTON_BACKGROUND,
    },
    cameraChipText: { fontSize: font(14), color: ON_PRIMARY_MUTED },
    oval: {
      width: scale(OVAL_WIDTH),
      height: scale(OVAL_HEIGHT),
      marginTop: -scale(OVAL_OFFSET_Y),
      borderRadius: "50%",
      borderWidth: 4,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "flex-end",
    },
    previewMask: {
      width: scale(OVAL_WIDTH + 2 * PREVIEW_MASK_WIDTH),
      height: scale(OVAL_HEIGHT + 2 * PREVIEW_MASK_WIDTH),
      marginTop: -scale(OVAL_OFFSET_Y),
      flexShrink: 0,
      borderRadius: "50%",
      borderWidth: scale(PREVIEW_MASK_WIDTH),
      borderColor: HEADER_NAVY,
      alignItems: "center",
      justifyContent: "center",
    },
    ovalInPreview: { marginTop: scale(0) },
    frozenFrame: {
      ...StyleSheet.absoluteFill,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: HEADER_NAVY,
    },
    frozenFrameImage: { transform: [{ scaleX: -1 }] },
    frozenFrameDim: { backgroundColor: FROZEN_FRAME_DIM },
    bandSpinner: { width: scale(34) },
    ovalIdle: { borderStyle: "dashed", borderColor: RIBBON_TEXT_MUTED },
    ovalFailed: { borderStyle: "dashed", borderColor: ERROR_COLOR },
    ovalRecognizing: { borderColor: PRIMARY_500 },
    ovalBlocked: { borderColor: ERROR_COLOR },
    head: {
      width: scale(116),
      height: scale(144),
      marginBottom: scale(11),
      borderRadius: "50%",
      borderWidth: 3,
      borderColor: HEADER_BUTTON_ACTIVE_BACKGROUND,
    },
    shoulders: {
      width: scale(180),
      height: scale(92),
      borderTopLeftRadius: scale(90),
      borderTopRightRadius: scale(90),
      borderWidth: 3,
      borderBottomWidth: 0,
      borderColor: HEADER_BUTTON_ACTIVE_BACKGROUND,
    },
    band: {
      position: "absolute",
      left: scale(BAND_INSET),
      right: scale(BAND_INSET),
      bottom: scale(BAND_INSET),
      flexDirection: "row",
      alignItems: "center",
      gap: scale(16),
      paddingHorizontal: scale(22),
      paddingVertical: verticalScale(BAND_PADDING_Y),
      borderRadius: RADIUS_XL,
      backgroundColor: HEADER_BUTTON_BACKGROUND,
    },
    bandIdle: { backgroundColor: PRIMARY_COLOR },
    bandBlocked: { backgroundColor: ERROR_COLOR },
    bandText: { flex: 1, gap: verticalScale(2) },
    bandTitle: { fontSize: font(22), fontWeight: "700", color: HEADER_TEXT },
    bandLine: { flex: 1, fontSize: font(18), color: HEADER_TEXT },
    bandSubtitle: { fontSize: font(16), color: RIBBON_TEXT_MUTED },
    bandSubtitleIdle: { color: PRIMARY_TINT_BACKGROUND },
    bandSubtitleBlocked: { color: DANGER_TINT_BACKGROUND },
    bandCount: { fontSize: font(15), color: RIBBON_TEXT_MUTED },
    bandButton: {
      height: verticalScale(BAND_BUTTON_HEIGHT),
      paddingHorizontal: scale(18),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: RADIUS_LG,
      borderWidth: 1,
      borderColor: HEADER_BUTTON_ACTIVE_BACKGROUND,
    },
    bandButtonText: { fontSize: font(16), fontWeight: "500", color: HEADER_TEXT },

    person: { alignItems: "center", gap: verticalScale(14), marginTop: -scale(70) },
    personRow: { flexDirection: "row", alignItems: "center", gap: scale(16) },
    personInfo: { gap: verticalScale(2) },
    personInfoLarge: { alignItems: "center", gap: verticalScale(14) },
    avatar: {
      width: scale(210),
      height: scale(210),
      borderRadius: RADIUS_PILL,
      borderWidth: 5,
      borderColor: ONLINE_DOT,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: PRIMARY_TINT_BACKGROUND,
    },
    avatarSmall: { width: scale(64), height: scale(64), borderWidth: 3 },
    avatarImage: { borderRadius: RADIUS_PILL },
    avatarText: { fontSize: font(70), fontWeight: "700", color: PRIMARY_700 },
    avatarTextSmall: { fontSize: font(22) },
    personName: { fontSize: font(30), fontWeight: "700", color: HEADER_TEXT },
    personNameSmall: { fontSize: font(22) },
    personMeta: { fontSize: font(18), color: RIBBON_TEXT_MUTED },
    personMetaSmall: { fontSize: font(16) },

    reason: {
      flex: 1,
      alignSelf: "stretch",
      paddingTop: verticalScale(76),
      paddingHorizontal: scale(36),
      paddingBottom:
        scale(BAND_INSET) +
        verticalScale(2 * BAND_PADDING_Y + BAND_BUTTON_HEIGHT + REASON_BAND_GAP),
      gap: verticalScale(22),
    },
    reasonScroll: { flex: 1 },
    reasonTitle: { fontSize: font(28), fontWeight: "700", color: HEADER_TEXT },
    reasonGrid: { gap: verticalScale(REASON_GRID_GAP) },
    reasonRow: { flexDirection: "row", gap: scale(REASON_GRID_GAP) },
    reasonButton: {
      ...reasonCell(scale),
      height: Math.max(MIN_TOUCH_TARGET_DP, verticalScale(REASON_BUTTON_HEIGHT)),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: RADIUS_XL,
      borderColor: HEADER_BUTTON_ACTIVE_BACKGROUND,
      backgroundColor: HEADER_BUTTON_BACKGROUND,
    },
    // Hueco junto al último motivo impar: misma caja que el botón, invisible.
    reasonSpacer: { ...reasonCell(scale), borderColor: "transparent" },
    reasonButtonText: {
      fontSize: font(REASON_BUTTON_FONT),
      fontWeight: "500",
      color: HEADER_TEXT,
      textAlign: "center",
    },

    clockCard: {
      ...CARD_FORM,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: scale(12),
      paddingHorizontal: scale(22),
      paddingVertical: verticalScale(14),
    },
    timeRow: { flexDirection: "row", alignItems: "baseline", gap: scale(6) },
    clockTime: { fontSize: font(40), fontWeight: "700", color: PRIMARY_500 },
    clockPeriod: { fontSize: font(17), fontWeight: "500", color: PRIMARY_500 },
    clockInfo: { flexShrink: 1, alignItems: "flex-end", gap: verticalScale(2) },
    clockLabel: { fontSize: font(13), fontWeight: "500", color: TEXT_MUTED },
    clockDate: { fontSize: font(15), color: TEXT_PRIMARY, textAlign: "right" },

    infoCard: { ...CARD_FORM, flex: 1, overflow: "hidden" },
    infoHead: {
      flexDirection: "row",
      alignItems: "center",
      gap: scale(14),
      paddingHorizontal: scale(22),
      paddingVertical: verticalScale(16),
      backgroundColor: SUCCESS_TINT_BORDER,
    },
    infoHeadBlocked: {
      backgroundColor: DANGER_TINT_BACKGROUND,
      borderBottomWidth: 1,
      borderBottomColor: DANGER_TINT_BORDER,
    },
    infoHeadText: { flex: 1, fontSize: font(16), lineHeight: font(22), color: TEXT_PRIMARY },
    infoTitle: { flex: 1, fontSize: font(22), fontWeight: "700", color: TEXT_PRIMARY },
    infoTitleError: { color: ERROR_TEXT },
    infoBody: {
      flex: 1,
      minHeight: 0,
      paddingHorizontal: scale(22),
      paddingVertical: verticalScale(20),
      gap: verticalScale(14),
    },

    pill: {
      paddingHorizontal: scale(12),
      paddingVertical: verticalScale(6),
      borderRadius: RADIUS_PILL,
      borderWidth: 1,
    },
    pillText: { fontSize: font(15), fontWeight: "500" },
    pillBlue: { backgroundColor: PRIMARY_TINT_50, borderColor: PRIMARY_TINT_BORDER },
    pillBlueText: { color: PRIMARY_700 },
    pillWarning: { backgroundColor: WARNING_TINT_BACKGROUND, borderColor: WARNING_TINT_BORDER },
    pillWarningText: { color: WARNING_TEXT_STRONG },
    pillSuccess: { backgroundColor: SUCCESS_TINT_BACKGROUND, borderColor: SUCCESS_TINT_BORDER },
    pillSuccessText: { color: SUCCESS_COLOR },
    pillError: { backgroundColor: CARD_BACKGROUND, borderColor: DANGER_TINT_BORDER },
    pillErrorText: { color: ERROR_TEXT },

    caption: { fontSize: font(14), fontWeight: "500", color: TEXT_MUTED },
    chipRow: { flexDirection: "row", flexWrap: "wrap", gap: scale(10) },
    chip: {
      paddingHorizontal: scale(14),
      paddingVertical: verticalScale(7),
      borderRadius: RADIUS_PILL,
      backgroundColor: PRIMARY_TINT_BACKGROUND,
    },
    chipText: { fontSize: font(15), fontWeight: "500", color: PRIMARY_700 },
    notice: {
      flexDirection: "row",
      alignItems: "center",
      gap: scale(12),
      paddingHorizontal: scale(16),
      paddingVertical: verticalScale(14),
      borderRadius: RADIUS_LG,
      borderWidth: 1,
      borderColor: ERROR_TINT_BORDER,
      backgroundColor: ERROR_TINT_BACKGROUND,
    },
    noticeText: { flex: 1, fontSize: font(17), fontWeight: "700", color: ERROR_TEXT },
    // Mismo aviso de feriado que Registrar Acceso (holidayNotice de punchinout).
    holidayNotice: {
      flexDirection: "row",
      alignItems: "center",
      gap: scale(12),
      paddingHorizontal: scale(16),
      paddingVertical: verticalScale(14),
      borderRadius: RADIUS_LG,
      borderWidth: 1,
      borderColor: WARNING_TINT_BORDER,
      backgroundColor: WARNING_TINT_BACKGROUND,
    },
    holidayNoticeText: { flex: 1, fontSize: font(17), fontWeight: "600", color: WARNING_TEXT_STRONG },

    step: {
      flexDirection: "row",
      alignItems: "center",
      gap: scale(14),
      paddingHorizontal: scale(16),
      paddingVertical: verticalScale(14),
      borderRadius: RADIUS_LG,
      borderWidth: 1,
    },
    stepDone: { backgroundColor: SUCCESS_TINT_50, borderColor: SUCCESS_TINT_BORDER },
    stepActive: {
      flexDirection: "column",
      alignItems: "stretch",
      gap: verticalScale(10),
      backgroundColor: PRIMARY_TINT_50,
      borderColor: PRIMARY_TINT_BORDER,
    },
    stepPending: { backgroundColor: SURFACE_SUBTLE, borderColor: CARD_BORDER },
    stepHead: { flexDirection: "row", alignItems: "center", gap: scale(14) },
    stepLabel: { flex: 1, fontSize: font(18), fontWeight: "500", color: TEXT_PRIMARY },
    stepLabelPending: { fontWeight: "400", color: TEXT_MUTED },
    stepValue: { fontSize: font(15), fontWeight: "700", color: PRIMARY_700 },
    progressTrack: {
      height: verticalScale(8),
      borderRadius: RADIUS_PILL,
      backgroundColor: PRIMARY_TINT_BACKGROUND,
      overflow: "hidden",
    },
    progressFill: {
      width: "60%",
      height: "100%",
      borderRadius: RADIUS_PILL,
      backgroundColor: PRIMARY_COLOR,
    },
    progressSegment: {
      height: "100%",
      borderRadius: RADIUS_PILL,
      backgroundColor: PRIMARY_COLOR,
    },
    cardCancel: {
      ...FOOTER_BTN_CANCEL,
      height: verticalScale(48),
      marginTop: "auto",
      alignItems: "center",
      justifyContent: "center",
    },
    cardCancelText: { fontSize: font(16), fontWeight: "600", color: TEXT_SECONDARY },

    punchCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: scale(PUNCH_CARD_GAP),
      paddingHorizontal: scale(22),
      paddingVertical: verticalScale(PUNCH_CARD_PADDING_Y),
      borderRadius: RADIUS_XL,
      backgroundColor: SUCCESS_COLOR,
      ...SHADOW_MD,
    },
    punchIcon: {
      width: scale(PUNCH_ICON_SIZE),
      height: scale(PUNCH_ICON_SIZE),
      borderRadius: RADIUS_PILL,
      borderWidth: 2,
      borderColor: HEADER_BUTTON_ACTIVE_BACKGROUND,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: HEADER_BUTTON_BACKGROUND,
    },
    punchInfo: { alignItems: "center", gap: verticalScale(PUNCH_INFO_GAP) },
    punchLabel: {
      fontSize: font(13),
      fontWeight: "500",
      letterSpacing: 1,
      textTransform: "uppercase",
      color: SUCCESS_TINT_BACKGROUND,
    },
    punchTime: { fontSize: font(PUNCH_TIME_FONT), fontWeight: "700", color: HEADER_TEXT },
    punchPeriod: {
      fontSize: font(PUNCH_PERIOD_FONT),
      fontWeight: "500",
      color: SUCCESS_TINT_BACKGROUND,
    },
    punchDate: { fontSize: font(14), color: SUCCESS_TINT_50 },
    grid: { flexDirection: "row", gap: scale(10) },
    // Etiqueta y valor en una línea; si no caben, el valor baja a la siguiente.
    gridCell: {
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: scale(GRID_CELL_GAP_X),
      rowGap: verticalScale(GRID_CELL_GAP_Y),
      paddingHorizontal: scale(GRID_CELL_PADDING_X),
      paddingVertical: verticalScale(GRID_CELL_PADDING_Y),
      borderRadius: RADIUS_LG,
      borderWidth: 1,
      borderColor: CARD_BORDER_V2,
      backgroundColor: FIELD_BACKGROUND,
    },
    gridLabel: { fontSize: font(13), color: TEXT_MUTED },
    cellPill: {
      alignSelf: "center",
      paddingHorizontal: scale(10),
      paddingVertical: verticalScale(CELL_PILL_PADDING_Y),
      borderRadius: RADIUS_PILL,
    },
    cellPillBlue: { backgroundColor: PRIMARY_TINT_BACKGROUND },
    cellPillText: { fontSize: font(14), fontWeight: "500" },
    detailValue: { fontSize: font(16), fontWeight: "700", color: TEXT_PRIMARY },
    detailLate: { color: WARNING_COLOR },
    message: { fontSize: font(17), lineHeight: font(25), color: TEXT_BODY },
    banner: {
      flexDirection: "row",
      gap: scale(14),
      padding: scale(18),
      borderRadius: RADIUS_LG,
      borderWidth: 1,
      borderColor: ERROR_TINT_BORDER,
      backgroundColor: ERROR_TINT_BACKGROUND,
    },
    bannerText: { flex: 1, fontSize: font(18), lineHeight: font(27), color: ERROR_TEXT },

    history: { flex: 1, minHeight: 0, gap: verticalScale(10) },
    historyHead: { flexDirection: "row", alignItems: "center", gap: scale(10) },
    historyTitle: { fontSize: font(17), fontWeight: "700", color: TEXT_PRIMARY },
    historyHint: { marginLeft: "auto", fontSize: font(13), color: TEXT_MUTED },
    historyScroll: { flex: 1 },
    historyList: {
      gap: verticalScale(8),
      marginLeft: scale(9),
      paddingLeft: scale(16),
      borderLeftWidth: 2,
      borderLeftColor: CARD_BORDER,
    },
    historyRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: scale(12),
      paddingHorizontal: scale(14),
      paddingVertical: verticalScale(10),
      borderRadius: RADIUS_LG,
      borderWidth: 1,
      borderColor: CARD_BORDER_V2,
      backgroundColor: CARD_BACKGROUND,
    },
    historyRowNew: { borderColor: PRIMARY_TINT_BORDER, backgroundColor: PRIMARY_TINT_50 },
    historyLabel: { flex: 1, fontSize: font(16), fontWeight: "500", color: TEXT_PRIMARY },
    historyTime: { fontSize: font(15), color: TEXT_MUTED },
    historyChip: {
      paddingHorizontal: scale(10),
      paddingVertical: verticalScale(3),
      borderRadius: RADIUS_PILL,
    },
    historyChipText: { fontSize: font(13), fontWeight: "500" },
  });
}

export type TabletPunchStyles = ReturnType<typeof createTabletPunchStyles>;
