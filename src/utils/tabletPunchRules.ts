import type {
  TabletPosition,
  TodayHoliday,
  User,
  UserSchedule,
} from "../../types/typeStore/SchoolStoreType";
import { getBreakWindowConfig } from "../constants/breakWindow";
import {
  DANGER_TINT_BACKGROUND,
  ERROR_COLOR,
  SUCCESS_TINT_BACKGROUND,
  WARNING_ACCENT,
  WARNING_TINT_BACKGROUND,
} from "../constants/colors";
import type { TabletIdentifyResponse, TabletSchoolUser } from "./tabletPunchApi";
import { ADMIN_PUNCH_TYPE_MAP } from "./adminPunchRules";
import {
  getNextPunchKind,
  getVisiblePunchCategories,
  PUNCH_TYPE_LABELS,
  type PunchKind,
  type PunchVisibilityInput,
} from "./punchActionRules";
import { isLocationValidationEnabled, type PunchCoordinates } from "./punchLocation";
import {
  buildOpenDayFromChooseSchool,
  findLastJornadaPunch,
  formatLateDuration,
  getBreakTagCategoryId,
  getButtonVisibilityMinutes,
  getLateMinutes,
  getPendingOpenDayDate,
  getScheduleForDay,
  getStatusColor,
  getUsableFhPermission,
  getWorkflowCategories,
  isApplyFlagEnabled,
  isBreakVisible,
  isJornadaStartType,
  isNonWorkingHoliday,
  parseBackendDate,
  resolvePunchTypeForApi,
  tagsOfCategory,
  toRD,
  toRDDateString,
  WEEK_DAYS,
  type PunchCategory,
  type PunchEvent,
  type Tag,
  type UserDayPermission,
} from "./punchRules";

export type TabletPunchState =
  | "idle"
  | "recognizing"
  | "reason"
  | "registered"
  | "noAction"
  | "blocked";

export interface TabletPunchFlow {
  state: TabletPunchState;
  attempts: number;
  /**
   * La última verificación no llegó a evaluar el rostro (red, sesión, cámara,
   * servicio). Solo se marca en idle; el siguiente start/cancel/fail la limpia.
   */
  unavailable?: true;
  message?: string;
  failReason?: TabletFailReason;
}

export type TabletFailReason = "liveness";

export const LIVENESS_FAILED_MESSAGE =
  "No pudimos verificar tu rostro. Mira de frente a la cámara, con buena luz.";

export const MAX_FACE_ATTEMPTS = 2;
export const AUTO_RETURN_SECONDS = 30;
export const BLOCKED_MESSAGE =
  "No pudimos validar tu identidad después de varios intentos. Por favor, comunícate con el administrador para continuar.";
export const NO_ACTION_MESSAGE = "No hay acciones disponibles en este momento según tu horario.";
export const UNAVAILABLE_MESSAGE =
  "No se pudo iniciar la verificación. Revisa la conexión e inténtalo de nuevo.";

export const LOCATION_UNAVAILABLE_MESSAGE =
  "No se pudo obtener la ubicación de la tableta. Inténtalo de nuevo.";
export const REASON_TIMEOUT_SECONDS = 60;
export const ATTEMPTS_RESET_SECONDS = 60;

export const INITIAL_TABLET_PUNCH_FLOW: TabletPunchFlow = { state: "idle", attempts: 0 };

export type TabletPunchLayout = "landscape" | "rotate" | "unsupported";

export const TABLET_MIN_SIDE = 600;
export const KIOSK_EXIT_HOLD_MS = 3000;
export const UNSUPPORTED_DEVICE_MESSAGE = "Este módulo solo está disponible en tableta.";
export const ROTATE_TABLET_MESSAGE = "Gira la tableta a horizontal.";

export const TABLET_PUNCH_PATH = "/tabletpunch";

export function shouldPromptLocationOnEnter(pathname: string): boolean {
  return pathname !== TABLET_PUNCH_PATH;
}

export function isTabletScreen(width: number, height: number): boolean {
  return Math.min(width, height) >= TABLET_MIN_SIDE;
}

export type AppOrientationLock = "portrait" | "unlocked";
export type OrientationRequest = AppOrientationLock | "landscape";

export function getAppOrientationLock(width: number, height: number): AppOrientationLock {
  return isTabletScreen(width, height) ? "unlocked" : "portrait";
}

export function getTabletPunchOrientation(deviceLock: AppOrientationLock): OrientationRequest | null {
  return deviceLock === "unlocked" ? "landscape" : null;
}

export function getTabletPunchLayout(width: number, height: number): TabletPunchLayout {
  if (!isTabletScreen(width, height)) return "unsupported";
  return width > height ? "landscape" : "rotate";
}

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

export function canStartRecognition(flow: TabletPunchFlow): boolean {
  return flow.state === "idle";
}

function failAttempt(flow: TabletPunchFlow, failReason?: TabletFailReason): TabletPunchFlow {
  const attempts = flow.attempts + 1;
  return {
    state: attempts >= MAX_FACE_ATTEMPTS ? "blocked" : "idle",
    attempts,
    ...(failReason ? { failReason } : {}),
  };
}

function keepFailReason(flow: TabletPunchFlow): Pick<TabletPunchFlow, "failReason"> {
  return flow.failReason ? { failReason: flow.failReason } : {};
}

export function canReturnToIdle(flow: TabletPunchFlow): boolean {
  return flow.state === "registered" || flow.state === "noAction" || flow.state === "blocked";
}

/** Subtítulo de la banda en registrado/sin acción/bloqueado: solo el panel izquierdo vuelve. */
export const RETURN_BAND_SUBTITLE = "Toca la imagen para volver al inicio";

/**
 * Qué hace un toque en el panel izquierdo (cámara): en idle arranca, en
 * registrado/sin acción/bloqueado vuelve al inicio, en lo demás nada. El panel
 * derecho (tarjeta e historial) nunca vuelve al inicio.
 */
export function getCameraPaneTap(flow: TabletPunchFlow): "start" | "return" | null {
  if (flow.state === "idle") return "start";
  return canReturnToIdle(flow) ? "return" : null;
}

export function hasFailedAttempt(flow: TabletPunchFlow): boolean {
  return flow.state === "idle" && flow.attempts > 0;
}

export function isVerificationUnavailable(flow: TabletPunchFlow): boolean {
  return flow.state === "idle" && flow.unavailable === true;
}

/**
 * Subestados de idle: "rest" muestra la
 * silueta sin cámara; "preview" muestra la cámara frontal en vivo dentro del
 * óvalo. El 1.er toque enciende la vista previa, el 2.º inicia el detector.
 */
export type TabletIdleView = "rest" | "preview";

/**
 * Acceso a la cámara para la vista previa: "granted" con permiso, "askable" si
 * aún se puede pedir, "unavailable" sin captura real, sin permiso (denegado
 * para siempre o aún sin leer) o tras un error al montar la cámara.
 */
export type TabletCameraAccess = "granted" | "askable" | "unavailable";

export type TabletIdleTap = "openPreview" | "requestPermission" | "startRecognition";

/** Segundos de vista previa sin 2.º toque antes de apagar la cámara. */
export const PREVIEW_IDLE_SECONDS = 30;
/**
 * Espera para que CameraX suelte la cámara entre la vista previa (expo-camera)
 * y el detector de Amplify. Ambos usan el mismo ProcessCameraProvider y hacen
 * unbindAll() al soltarla, así que el siguiente no debe bindear hasta que el
 * anterior terminó de desmontarse.
 */
export const CAMERA_RELEASE_MS = 400;
/** Si la vista previa aún no abría la cámara, su bind puede seguir en curso. */
export const CAMERA_RELEASE_NOT_READY_MS = 1000;

export const IDLE_BAND_START = "Toca la imagen para Registrar Acceso";
export const IDLE_BAND_OPEN_PREVIEW = "Toca la imagen para encender la cámara";
export const IDLE_BAND_PREVIEW = "Toca de nuevo para Registrar Acceso";
export const IDLE_BAND_SUBTITLE = "Mira de frente a la cámara";

export function resolveIdleTap(view: TabletIdleView, access: TabletCameraAccess): TabletIdleTap {
  if (view === "preview" || access === "unavailable") return "startRecognition";
  return access === "granted" ? "openPreview" : "requestPermission";
}

export interface TabletIdleBand {
  title: string;
  subtitle: string | null;
  a11yLabel: string;
}

export function getIdleBand(view: TabletIdleView, access: TabletCameraAccess): TabletIdleBand {
  if (view === "preview") {
    return { title: IDLE_BAND_PREVIEW, subtitle: null, a11yLabel: "Registrar Acceso" };
  }
  if (access === "unavailable") {
    return { title: IDLE_BAND_START, subtitle: IDLE_BAND_SUBTITLE, a11yLabel: "Registrar Acceso" };
  }
  return {
    title: IDLE_BAND_OPEN_PREVIEW,
    subtitle: IDLE_BAND_SUBTITLE,
    a11yLabel: "Encender la cámara",
  };
}

/**
 * Con la vista previa caída o sin permiso que se pueda pedir, idle se
 * comporta como siempre: silueta y 1 toque = detector.
 */
export function getCameraAccess(input: {
  previewFailed: boolean;
  permission: { granted: boolean; canAskAgain: boolean } | null;
}): TabletCameraAccess {
  const { previewFailed, permission } = input;
  if (previewFailed || !permission) return "unavailable";
  if (permission.granted) return "granted";
  return permission.canAskAgain ? "askable" : "unavailable";
}

/**
 * Paso de la vista previa al detector tras el 2.º toque:
 * - "session": la vista previa sigue viva mientras se crea la sesión.
 * - "frozen": se tomó un cuadro (o falló) y se desmontó la vista previa;
 *   se espera la liberación de la cámara y se pasan las credenciales.
 * - "detector": el detector ya está montado encima y el cuadro se desvanece.
 */
export type CameraHandoffStage = "session" | "frozen" | "detector";

export const PREPARING_CAMERA_MESSAGE = "Preparando cámara…";
/** Desvanecido del cuadro congelado una vez montado el detector. */
export const FRAME_FADE_MS = 300;
/** Si takePictureAsync no responde en este tiempo, se sigue sin cuadro. */
export const FRAME_CAPTURE_TIMEOUT_MS = 1500;

export function isCameraPreviewVisible(
  flow: TabletPunchFlow,
  view: TabletIdleView,
  access: TabletCameraAccess,
  handoff: CameraHandoffStage | null = null,
): boolean {
  if (view !== "preview" || access !== "granted") return false;
  if (flow.state === "idle") return true;
  return flow.state === "recognizing" && handoff === "session";
}

/** Etapa visible: en cuanto el detector se monta, el cuadro pasa a desvanecerse. */
export function getHandoffStage(
  stage: Exclude<CameraHandoffStage, "detector"> | null,
  detectorMounted: boolean,
): CameraHandoffStage | null {
  if (stage === null) return null;
  return detectorMounted ? "detector" : stage;
}

/** La banda "Preparando cámara…" se ve hasta que el detector está montado. */
export function isPreparingCamera(stage: CameraHandoffStage | null): boolean {
  return stage === "session" || stage === "frozen";
}

/** Ms que la cámara queda reservada al desmontar la vista previa. */
export function getPreviewReleaseMs(cameraReady: boolean): number {
  return cameraReady ? CAMERA_RELEASE_MS : CAMERA_RELEASE_NOT_READY_MS;
}

/** Ms que faltan para poder montar el siguiente usuario de la cámara. */
export function getCameraWaitMs(nowMs: number, busyUntilMs: number): number {
  return Math.max(0, busyUntilMs - nowMs);
}

/**
 * Filas de la tarjeta "Verificando…". "Rostro detectado" siempre está hecha
 * (el detector no avanza sin rostro); la fila activa la marca la fase.
 */
export type TabletCaptureStepId = "face" | "light" | "identify" | "action";
export type TabletCaptureStepStatus = "done" | "active" | "pending";

export const TABLET_CAPTURE_STEPS: readonly { id: TabletCaptureStepId; label: string }[] = [
  { id: "face", label: "Rostro detectado" },
  { id: "light", label: "Prueba de luz" },
  { id: "identify", label: "Identificación" },
  { id: "action", label: "Acción según tu horario" },
];

/** "light": detector en curso; "identify": tras onAnalysisComplete; "action": ya identificado. */
export type TabletCapturePhase = Exclude<TabletCaptureStepId, "face">;

export function getCapturePhase(input: {
  analysisComplete: boolean;
  identified: boolean;
}): TabletCapturePhase {
  if (input.identified) return "action";
  return input.analysisComplete ? "identify" : "light";
}

export function getCaptureSteps(
  phase: TabletCapturePhase,
): { id: TabletCaptureStepId; label: string; status: TabletCaptureStepStatus }[] {
  const activeIndex = TABLET_CAPTURE_STEPS.findIndex((step) => step.id === phase);
  return TABLET_CAPTURE_STEPS.map((step, index) => ({
    ...step,
    status: index < activeIndex ? "done" : index === activeIndex ? "active" : "pending",
  }));
}

/** Evento del reductor que corresponde a un fin de captura sin reconocimiento. */
export type LivenessErrorEvent = "cancel" | "fail" | "unavailable" | "rotation";

export const ROTATION_NOT_SUPPORTED_CODE = "DeviceRotationNotSupported";
export const ROTATION_NOT_SUPPORTED_MESSAGE =
  "No se pudo iniciar la verificación. Comunícate con el administrador.";

/** El usuario tocó la X del detector. */
const LIVENESS_CANCEL_CODES = new Set(["UserCancelledException"]);

/**
 * La persona no completó el reto a tiempo (no puso la cara en el óvalo, o la
 * sesión venció durante el reto): esto sí cuenta como intento.
 */
const LIVENESS_ATTEMPT_CODES = new Set([
  "FaceInOvalMatchExceededTimeLimitException",
  "SessionTimedOutException",
]);

/**
 * Clasifica el `code` del onError del detector nativo (nombre de la subclase
 * de FaceLivenessDetectionException). Todo lo que no es cancelación ni culpa
 * de la persona (AccessDenied, SessionNotFound, CameraPermissionDenied,
 * VideoEncoding/VideoMuxing, UnsupportedChallengeType, el genérico
 * FaceLivenessDetectionException de servicio/validación/red y cualquier código
 * nuevo o ausente) es "unavailable": vuelve a la espera sin gastar intento.
 */
export function classifyLivenessError(code: string | number | undefined): LivenessErrorEvent {
  const key = String(code ?? "");
  if (LIVENESS_CANCEL_CODES.has(key)) return "cancel";
  if (LIVENESS_ATTEMPT_CODES.has(key)) return "fail";
  if (key === ROTATION_NOT_SUPPORTED_CODE) return "rotation";
  return "unavailable";
}

export function getAttemptNumber(flow: TabletPunchFlow): number {
  return flow.state === "recognizing" ? flow.attempts + 1 : flow.attempts;
}

export function formatAttempt(n: number): string {
  return `Intento ${n} de ${MAX_FACE_ATTEMPTS}`;
}

function formatAttemptsLeft(attempts: number): string {
  const left = Math.max(MAX_FACE_ATTEMPTS - attempts, 0);
  return left === 1 ? "Te queda 1 intento." : `Te quedan ${left} intentos.`;
}

export function formatRemainingAttempts(attempts: number): string {
  return `No te reconocimos. ${formatAttemptsLeft(attempts)}`;
}

export function getFailedAttemptMessage(flow: TabletPunchFlow): string {
  return flow.failReason === "liveness"
    ? `${LIVENESS_FAILED_MESSAGE} ${formatAttemptsLeft(flow.attempts)}`
    : formatRemainingAttempts(flow.attempts);
}

export function formatRDClock(date: Date): { time: string; period: "a. m." | "p. m." } {
  const { hours, minutes, seconds } = toRD(date);
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return {
    time: `${h12}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`,
    period: hours < 12 ? "a. m." : "p. m.",
  };
}

export function formatRDLongDate(date: Date): string {
  const { weekDay, day, month, year } = toRD(date);
  return `${WEEK_DAYS[weekDay]}, ${day} de ${MONTHS[month]} de ${year}`;
}

export function formatRDMarkedDay(date: Date): string {
  const { weekDay, day, month } = toRD(date);
  return `${WEEK_DAYS[weekDay]} ${day} ${MONTHS[month].slice(0, 3)}.`;
}

export const TABLET_ACTION_PRIORITY: PunchCategory[] = ["Jornada", "Almuerzo", "Break"];

export interface TabletAction {
  category: PunchCategory;
  kind: PunchKind;
  type: string;
  label: string;
  requiresReason: boolean;
}

export function buildTabletPunchInput({
  now,
  userSchedules,
  punchesToday,
  permissions,
  companySettings,
  userSettings,
  holiday,
}: {
  now: Date;
  userSchedules: UserSchedule[];
  punchesToday: PunchEvent[];
  permissions: UserDayPermission[];
  companySettings: Record<string, unknown> | null | undefined;
  userSettings: Record<string, unknown> | null | undefined;
  holiday: TodayHoliday | null;
}): PunchVisibilityInput {
  return {
    now,
    schedule: getScheduleForDay(userSchedules, now),
    punches: punchesToday,
    permissions,
    holiday,
    buttonVisibility: getButtonVisibilityMinutes(companySettings),
    breakConfig: getBreakWindowConfig(companySettings),
    applyLunch: isApplyFlagEnabled(companySettings, userSettings, "isApplyLunch"),
    applyBreak: isApplyFlagEnabled(companySettings, userSettings, "isApplyBreak"),
  };
}

export function resolveTabletAction(
  input: PunchVisibilityInput & { hasBreakTags: boolean },
): TabletAction | null {
  const visible = getVisiblePunchCategories(input);
  const category = TABLET_ACTION_PRIORITY.find((c) => visible.includes(c));
  if (!category) return null;
  const kind = getNextPunchKind(input.punches, category);
  const type = resolvePunchTypeForApi(
    ADMIN_PUNCH_TYPE_MAP[category][kind],
    input.punches,
    input.permissions,
    input.now,
  );
  return {
    category,
    kind,
    type,
    label: PUNCH_TYPE_LABELS[type] ?? type,
    requiresReason: isBreakStartType(type) && input.hasBreakTags,
  };
}

const onOff = (value: boolean) => (value ? "sí" : "no");

/**
 * Una línea para el log cuando `resolveTabletAction` no da acción: jornada
 * activa, categorías del flujo, horario, feriado, flags efectivos
 * (isApplyLunch/isApplyBreak), ventanas del Break vigentes y permisos del día
 * (solo cuántos y sus horas). Sin nombres, ids ni datos de la persona.
 */
export function describeNoTabletAction(input: PunchVisibilityInput): string {
  const { now, schedule, punches, permissions, holiday, breakConfig: b } = input;
  const jornadaActive = isJornadaStartType(findLastJornadaPunch(punches)?.type ?? "");
  const permissionHours = permissions
    .map((p) => `${String(p.fromTime ?? "").slice(0, 5)}–${String(p.toTime ?? "").slice(0, 5)}`)
    .join(", ");
  return [
    `jornada ${jornadaActive ? "activa" : "no activa"}`,
    `flujo: ${getWorkflowCategories(punches).join("/")}`,
    `horario: ${
      schedule
        ? `${String(schedule.workEntryTime ?? "").slice(0, 5)}–${String(schedule.workExitTime ?? "").slice(0, 5)}`
        : "sin horario hoy"
    }`,
    `feriado: ${holiday ? (holiday.working ? "laborable" : "sí") : "no"}`,
    `isApplyLunch: ${onOff(input.applyLunch)}`,
    `isApplyBreak: ${onOff(input.applyBreak)}`,
    `Break ventanas (min): entrada+${b.startAfterEntry} almuerzo−${b.endBeforeLunch} ` +
      `tras almuerzo+${b.startAfterLunch} salida−${b.endBeforeExit} enfriamiento ${b.cooldownAfterBreak}`,
    `Break en ventana: ${onOff(isBreakVisible(punches, now, schedule, b))}`,
    `permisos: ${permissions.length}${permissionHours ? ` (${permissionHours})` : ""}`,
  ].join(" · ");
}

const HOLIDAY_NOTICE_BASE = "Hoy es día no laborable";

const holidayReason = (holiday: TodayHoliday | null) => holiday?.name.trim() ?? "";

/**
 * Aviso de reposo (mismo texto base que Registrar Acceso): solo si hoy (RD)
 * es el feriado no laborable, así al cambiar de día deja de salir.
 */
export function formatTabletHolidayNotice(holiday: TodayHoliday | null, now: Date): string | null {
  if (!isNonWorkingHoliday(holiday, now)) return null;
  const reason = holidayReason(holiday);
  return reason ? `${HOLIDAY_NOTICE_BASE}: ${reason}.` : `${HOLIDAY_NOTICE_BASE}.`;
}

/**
 * Texto de "sin acción". Es del feriado cuando hoy es no laborable, la
 * jornada no está activa (la salida nunca la bloquea el feriado) y no hay un
 * permiso Fuera de Horario utilizable (con FH sí se entra en feriado).
 * Cualquier otra causa conserva NO_ACTION_MESSAGE.
 */
export function getTabletNoActionMessage(input: PunchVisibilityInput): string {
  const { now, punches, permissions, holiday } = input;
  const holidayBlocks =
    isNonWorkingHoliday(holiday, now) &&
    !isJornadaStartType(findLastJornadaPunch(punches)?.type ?? "") &&
    !getUsableFhPermission(permissions, punches, now);
  if (!holidayBlocks) return NO_ACTION_MESSAGE;
  const reason = holidayReason(holiday);
  return `${HOLIDAY_NOTICE_BASE}${reason ? ` (${reason})` : ""}. No hay acciones disponibles.`;
}

export function getTabletOpenDay(identity: TabletIdentifyResponse): Date | null {
  return getPendingOpenDayDate(
    buildOpenDayFromChooseSchool({
      punchOpen: identity.schoolUser.punchOpen,
      dateOpen: identity.schoolUser.dateOpen,
      openDayEvents: identity.openDayEvents,
    }),
  );
}

export function formatOpenDayMessage(date: Date): string {
  const [, month, day] = toRDDateString(date).split("-");
  return `Tienes la jornada del ${day}/${month} sin cerrar. Ciérrala desde tu teléfono o comunícate con el administrador.`;
}

export const TABLET_COMPANY_REFRESH_MS = 30 * 60_000;
export const TABLET_COMPANY_CHECK_MS = 60_000;

export function shouldRefreshTabletCompany(lastAt: number | null, nowMs: number): boolean {
  if (lastAt === null || nowMs - lastAt >= TABLET_COMPANY_REFRESH_MS) return true;
  return toRDDateString(new Date(lastAt)) !== toRDDateString(new Date(nowMs));
}

export function getSessionCompanySettings(user: User | null): Record<string, unknown> | null {
  const settings = user?.user?.schoolUsers?.[0]?.school?.settings ?? user?.school?.settings;
  return settings && typeof settings === "object" ? settings : null;
}

export function selectBreakTags(
  allTags: Tag[],
  settings: Record<string, unknown> | null,
  previous: Tag[] | null,
): Tag[] | null {
  return allTags.length === 0 ? previous : tagsOfCategory(allTags, getBreakTagCategoryId(settings));
}

export const BREAK_TAGS_UNAVAILABLE_MESSAGE =
  "No se pudieron cargar los motivos del Break. Inténtalo de nuevo.";

export function needsBreakTagsLoad(
  action: TabletAction,
  breakTags: Tag[] | null,
  settings: Record<string, unknown> | null,
): boolean {
  return (
    isBreakStartType(action.type) &&
    breakTags === null &&
    getBreakTagCategoryId(settings) !== undefined
  );
}

export type TabletPermissionKind = "camera" | "location";

export interface TabletPermissionStatus {
  granted: boolean;
  canAskAgain: boolean;
}

export interface TabletMissingPermission {
  kind: TabletPermissionKind;
  canAskAgain: boolean;
}

export const TABLET_PERMISSION_LABELS: Record<TabletPermissionKind, string> = {
  camera: "Cámara",
  location: "Ubicación",
};

export const PERMISSIONS_REQUIRED_TITLE = "Permisos requeridos";
export const PERMISSIONS_REQUIRED_MESSAGE =
  "Para registrar el acceso con reconocimiento facial, la tableta necesita:";
export const PERMISSION_ASKABLE_TEXT = "Pendiente";
export const PERMISSION_DENIED_TEXT = "Denegado: actívalo en Ajustes";

export const PERMISSIONS_READ_TIMEOUT_MS = 5000;

export function getMissingTabletPermissions(input: {
  camera: TabletPermissionStatus | null;
  location: TabletPermissionStatus | null;
  locationRequired: boolean;
  readIncomplete: boolean;
}): TabletMissingPermission[] | null {
  const entries: [TabletPermissionKind, TabletPermissionStatus | null][] = [["camera", input.camera]];
  if (input.locationRequired) entries.push(["location", input.location]);
  if (!input.readIncomplete && entries.some(([, status]) => !status)) return null;
  return entries
    .filter(([, status]) => !status?.granted)
    .map(([kind, status]) => ({ kind, canAskAgain: status?.canAskAgain ?? true }));
}

export function canAskTabletPermissions(missing: TabletMissingPermission[]): boolean {
  return missing.some((permission) => permission.canAskAgain);
}

export const TABLET_POSITION_MAX_AGE_MS = 30 * 60_000;
export const TABLET_POSITION_REFRESH_MS = 10 * 60_000;

export function getValidTabletPosition(
  saved: TabletPosition | null,
  nowMs: number,
): PunchCoordinates | null {
  return saved && nowMs - saved.at < TABLET_POSITION_MAX_AGE_MS ? saved.coords : null;
}

/**
 * Tras una lectura fallida, el ponche vuelve a pedir una lectura nueva solo si
 * pasaron MÁS de estos ms desde el fallo; antes usa el respaldo sin leer (cada
 * lectura fallida espera ~10 s). Independiente del refresco en segundo plano
 * (foco + cada TABLET_POSITION_REFRESH_MS).
 */
export const TABLET_POSITION_RETRY_MS = 60_000;

/**
 * Qué hacer al ponchar: "saved" usar la guardada vigente, "join" esperar la
 * lectura que ya está en curso, "fallback" no leer (falló hace poco) y
 * "read" pedir una lectura nueva.
 */
export type TabletLocationPlan = "saved" | "join" | "read" | "fallback";

export function planTabletLocation({
  hasValidSaved,
  inFlight,
  lastFailureAt,
  nowMs,
}: {
  hasValidSaved: boolean;
  inFlight: boolean;
  lastFailureAt: number | null;
  nowMs: number;
}): TabletLocationPlan {
  if (hasValidSaved) return "saved";
  if (inFlight) return "join";
  if (lastFailureAt !== null && nowMs - lastFailureAt <= TABLET_POSITION_RETRY_MS) return "fallback";
  return "read";
}

export function resolveTabletCoordinates(
  fresh: PunchCoordinates | null,
  saved: TabletPosition | null,
  dev: PunchCoordinates | null,
): PunchCoordinates | null {
  return fresh ?? (saved ? null : dev);
}

export function isTabletLocationRequired(
  userSettings: Record<string, unknown> | null | undefined,
  companySettings: Record<string, unknown> | null | undefined,
): boolean {
  return isLocationValidationEnabled(
    userSettings as { isValidLocation?: boolean } | undefined,
    companySettings as { isValidLocation?: boolean } | undefined,
  );
}

export function parseDevCoordinates(
  raw: string | undefined,
): { latitude: number; longitude: number } | null {
  const parts = (raw ?? "").split(",").map((part) => part.trim());
  if (parts.length !== 2 || parts.some((part) => part === "")) return null;
  const [latitude, longitude] = parts.map(Number);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

const DATE_ONLY_TEXT_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Hora del ponche registrado: la `createdDate` del evento que devuelve
 * /punches/tablet (la que guardó el servidor). Sin ella, o si solo trae la
 * fecha, la hora local del envío.
 */
export function resolveTabletPunchedAt(
  event: { createdDate?: unknown } | null | undefined,
  sentAt: Date,
): Date {
  const raw = typeof event?.createdDate === "string" ? event.createdDate.trim() : "";
  if (!raw || DATE_ONLY_TEXT_RE.test(raw)) return sentAt;
  return parseBackendDate(raw) ?? sentAt;
}

/** Motivos del Break en filas de dos (la última puede quedar con uno). */
export function getReasonRows<T>(tags: T[]): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < tags.length; i += 2) rows.push(tags.slice(i, i + 2));
  return rows;
}

export const LIVENESS_DISABLED_MESSAGE =
  "La verificación facial no está disponible en esta compañía. Comunícate con el administrador.";

const LIVENESS_DISABLED_SERVER_TEXT = "la prueba de vida no esta habilitada";

/** ¿La sesión falló porque la compañía no tiene habilitada la prueba de vida? */
export function isLivenessDisabledMessage(message: unknown): boolean {
  if (typeof message !== "string") return false;
  const normalized = message
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  return normalized.includes(LIVENESS_DISABLED_SERVER_TEXT);
}

export function isBreakStartType(type: string): boolean {
  return type === ADMIN_PUNCH_TYPE_MAP.Break.inicio;
}

export interface TabletPunchResult {
  status: string;
  punchedAt: Date;
}

export interface TabletPunchSession {
  person: TabletSchoolUser;
  userSchedules: UserSchedule[];
  punchesToday: PunchEvent[];
  action: TabletAction | null;
  reason: Tag | null;
  result: TabletPunchResult | null;
}

export interface TabletPunchMachine {
  flow: TabletPunchFlow;
  session: TabletPunchSession | null;
}

export const INITIAL_TABLET_PUNCH_MACHINE: TabletPunchMachine = {
  flow: INITIAL_TABLET_PUNCH_FLOW,
  session: null,
};

export type TabletPunchEvent =
  | { type: "start" }
  | { type: "cancel" }
  | { type: "fail"; reason?: TabletFailReason }
  | { type: "unavailable" }
  | {
      type: "identified";
      identity: TabletIdentifyResponse;
      action: TabletAction | null;
      /** Texto de "sin acción" (getTabletNoActionMessage); se ignora si hay acción. */
      noActionMessage?: string;
    }
  | { type: "punched"; result: TabletPunchResult; reason?: Tag }
  | { type: "punchFailed"; reason?: TabletFailReason }
  | { type: "punchMessage"; message: string }
  | { type: "punchUnavailable"; message: string }
  | { type: "notice"; message: string }
  | { type: "attemptsExpired" }
  | { type: "reset" };

function isAwaitingPunch({ flow, session }: TabletPunchMachine): boolean {
  if (!session?.action || session.result) return false;
  return flow.state === "recognizing" || flow.state === "reason";
}

function nextStateAfterIdentify(action: TabletAction | null): TabletPunchState {
  if (!action) return "noAction";
  return action.requiresReason ? "reason" : "recognizing";
}

export function reduceTabletPunch(
  machine: TabletPunchMachine,
  event: TabletPunchEvent,
): TabletPunchMachine {
  const { flow, session } = machine;
  switch (event.type) {
    case "start":
      return canStartRecognition(flow)
        ? {
            flow: { state: "recognizing", attempts: flow.attempts, ...keepFailReason(flow) },
            session: null,
          }
        : machine;
    case "cancel":
      if (flow.state === "recognizing") {
        return {
          flow: { state: "idle", attempts: flow.attempts, ...keepFailReason(flow) },
          session: null,
        };
      }
      return flow.state === "reason" ? INITIAL_TABLET_PUNCH_MACHINE : machine;
    case "fail":
      if (flow.state !== "recognizing" || session) return machine;
      return { flow: failAttempt(flow, event.reason), session: null };
    case "unavailable":
      if (flow.state !== "recognizing" || session) return machine;
      return { flow: { state: "idle", attempts: flow.attempts, unavailable: true }, session: null };
    case "identified":
      if (flow.state !== "recognizing" || session) return machine;
      return {
        flow: {
          state: nextStateAfterIdentify(event.action),
          attempts: flow.attempts,
          ...(!event.action && event.noActionMessage ? { message: event.noActionMessage } : {}),
        },
        session: {
          person: event.identity.schoolUser,
          userSchedules: event.identity.userSchedules,
          punchesToday: event.identity.punchesToday,
          action: event.action,
          reason: null,
          result: null,
        },
      };
    case "punched": {
      if (!session?.action || session.result) return machine;
      const registered = { state: "registered" as const, attempts: 0 };
      if (flow.state === "recognizing" && !session.action.requiresReason) {
        return { flow: registered, session: { ...session, result: event.result } };
      }
      if (flow.state === "reason" && event.reason) {
        return {
          flow: registered,
          session: { ...session, reason: event.reason, result: event.result },
        };
      }
      return machine;
    }
    case "punchFailed":
      if (!isAwaitingPunch(machine)) return machine;
      return { flow: failAttempt(flow, event.reason), session: null };
    case "punchMessage":
      if (!isAwaitingPunch(machine)) return machine;
      return { flow: { state: "idle", attempts: flow.attempts, message: event.message }, session: null };
    case "punchUnavailable":
      if (!isAwaitingPunch(machine)) return machine;
      return {
        flow: { state: "idle", attempts: flow.attempts, unavailable: true, message: event.message },
        session: null,
      };
    case "notice":
      if (flow.state !== "recognizing" || session) return machine;
      return { flow: { state: "idle", attempts: flow.attempts, message: event.message }, session: null };
    case "attemptsExpired":
      return hasFailedAttempt(flow) ? INITIAL_TABLET_PUNCH_MACHINE : machine;
    case "reset":
      return canReturnToIdle(flow) ? INITIAL_TABLET_PUNCH_MACHINE : machine;
  }
}

export function getInitials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

export function formatPersonMeta(person: TabletSchoolUser): string {
  return `ID ${person.id} · ${person.role.name}`;
}

function formatRDClockLine(date: Date): string {
  const { time, period } = formatRDClock(date);
  return `${time} ${period}`;
}

export function getDisplayStatus(punch: Pick<PunchEvent, "status">): string {
  return punch.status || "A Tiempo";
}

export function getStatusTint(status: string): string {
  const color = getStatusColor(status);
  if (color === ERROR_COLOR) return DANGER_TINT_BACKGROUND;
  if (color === WARNING_ACCENT) return WARNING_TINT_BACKGROUND;
  return SUCCESS_TINT_BACKGROUND;
}

function getNewPunch(session: TabletPunchSession): PunchEvent | null {
  if (!session.action || !session.result) return null;
  return {
    id: 0,
    type: session.action.type,
    status: session.result.status,
    createdDate: session.result.punchedAt.toISOString(),
    tagId: session.reason?.id,
  };
}

export interface TabletPunchDetail {
  label: string;
  value: string;
}

export function getTabletPunchDetail(session: TabletPunchSession): TabletPunchDetail | null {
  const punch = getNewPunch(session);
  if (!punch) return null;
  const late = getLateMinutes(punch, session.userSchedules, getDisplayStatus(punch));
  if (late != null && late > 0) return { label: "Tardanza", value: formatLateDuration(late) };
  if (punch.type === ADMIN_PUNCH_TYPE_MAP.Break.inicio && session.reason) {
    return { label: "Motivo", value: session.reason.name };
  }
  return null;
}

export interface TabletHistoryRow {
  key: string;
  label: string;
  time: string;
  status: string;
  isNew: boolean;
}

export function getTabletHistory(session: TabletPunchSession): TabletHistoryRow[] {
  const fresh = getNewPunch(session);
  const punches = fresh ? [...session.punchesToday, fresh] : session.punchesToday;
  return punches
    .map((punch) => ({ punch, at: parseBackendDate(String(punch.createdDate ?? "")) }))
    .filter((row): row is { punch: PunchEvent; at: Date } => row.at !== null)
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .map(({ punch, at }) => ({
      key: punch === fresh ? "new" : String(punch.id),
      label: PUNCH_TYPE_LABELS[punch.type] ?? punch.type,
      time: formatRDClockLine(at),
      status: getDisplayStatus(punch),
      isNew: punch === fresh,
    }));
}
