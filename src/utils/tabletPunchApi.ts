import axios from "axios";
import { useSchoolStore } from "../../store/useSchoolStore";
import type { TodayHoliday, UserSchedule } from "../../types/typeStore/SchoolStoreType";
import { buildTodayHoliday, type PunchEvent, type UserDayPermission } from "./punchRules";
import * as Storage from "./storage";
import { readTaskrMessage } from "./taskerApi";

export const LIVENESS_SESSION_ERROR = "No se pudo iniciar la verificación facial.";

const LIVENESS_SESSION_TIMEOUT_MS = 20_000;

export interface LivenessCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
  expiration: string;
}

export type CreateLivenessSessionResult =
  | {
      ok: true;
      sessionId: string;
      region: string;
      credentials: LivenessCredentials;
      message: string;
    }
  | { ok: false; sessionId: null; region: null; credentials: null; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

function failure(message: unknown): CreateLivenessSessionResult {
  return {
    ok: false,
    sessionId: null,
    region: null,
    credentials: null,
    message: readTaskrMessage(message, LIVENESS_SESSION_ERROR),
  };
}

export function parseLivenessCredentials(raw: unknown): LivenessCredentials | null {
  if (!isRecord(raw)) return null;
  const { accessKeyId, secretAccessKey, sessionToken, expiration } = raw;
  if (!isText(accessKeyId) || !isText(secretAccessKey) || !isText(sessionToken) || !isText(expiration)) {
    return null;
  }
  return { accessKeyId, secretAccessKey, sessionToken, expiration };
}

export function parseLivenessSessionResponse(body: unknown): CreateLivenessSessionResult {
  if (!isRecord(body) || body.success !== true) {
    return failure(isRecord(body) ? body.message : null);
  }
  const data = isRecord(body.data) ? body.data : {};
  const credentials = parseLivenessCredentials(data.credentials);
  if (!credentials || !isText(data.sessionId) || !isText(data.region)) return failure(null);
  return {
    ok: true,
    sessionId: data.sessionId,
    region: data.region,
    credentials,
    message: readTaskrMessage(body.message, ""),
  };
}

export interface TabletSessionCredentials {
  token: string;
  urlColegio: string;
}

/**
 * Token y servidor leídos en el momento de cada llamada: primero el store y,
 * si falta, SecureStore (misma lectura que Registrar Acceso,
 * punchinout.tsx `getToken`). Tras cerrar sesión y volver a entrar, el login
 * guarda el token solo en SecureStore y `store.token` sigue en null hasta
 * reiniciar la app; leer solo el store dejaba la tableta sin sesión.
 */
export async function getTabletSessionCredentials(): Promise<TabletSessionCredentials | null> {
  try {
    const state = useSchoolStore.getState();
    const token = state.token || (await Storage.getItemAsync("token"));
    const urlColegio = state.urlColegio || (await Storage.getItemAsync("urlColegio"));
    if (!token || !urlColegio) {
      console.warn(
        "[tabletpunch] sin sesión:",
        `token ${token ? "ok" : "falta"}, servidor ${urlColegio ? "ok" : "falta"}`,
      );
      return null;
    }
    return { token, urlColegio };
  } catch {
    return null;
  }
}

const LOG_MESSAGE_MAX = 160;

/** Texto apto para log: sin "Bearer …", sin saltos de línea y recortado. */
export function sanitizeLogText(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const clean = value
    .replace(/Bearer\s+\S+/gi, "Bearer ***")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > LOG_MESSAGE_MAX ? `${clean.slice(0, LOG_MESSAGE_MAX)}…` : clean;
}

/**
 * Una línea con lo que sirve para diagnosticar un fallo de red/servidor:
 * `error.code` de axios, status HTTP (si hubo respuesta) y el `message` del
 * cuerpo. Nunca incluye headers, URL ni el cuerpo completo.
 */
export function describeRequestError(error: unknown): string {
  const e = (isRecord(error) ? error : {}) as {
    code?: unknown;
    message?: unknown;
    response?: { status?: unknown; data?: unknown };
  };
  const parts = [`code=${typeof e.code === "string" && e.code ? e.code : "—"}`];
  const status = isRecord(e.response) ? e.response.status : undefined;
  parts.push(typeof status === "number" ? `HTTP ${status}` : "sin respuesta HTTP");
  const data = isRecord(e.response) ? e.response.data : undefined;
  const server = sanitizeLogText(isRecord(data) ? data.message : null);
  if (server) parts.push(`servidor: "${server}"`);
  const local = sanitizeLogText(e.message);
  if (local) parts.push(`error: "${local}"`);
  return parts.join(" · ");
}

/** Igual que `describeRequestError` para una respuesta que llegó pero no sirve. */
export function describeFailedBody(status: unknown, body: unknown): string {
  const parts = [typeof status === "number" ? `HTTP ${status}` : "HTTP ?"];
  if (!isRecord(body)) {
    parts.push("cuerpo no es objeto");
    return parts.join(" · ");
  }
  parts.push(`success=${String(body.success)}`);
  const server = sanitizeLogText(body.message);
  if (server) parts.push(`servidor: "${server}"`);
  return parts.join(" · ");
}

export async function createLivenessSession(): Promise<CreateLivenessSessionResult> {
  const session = await getTabletSessionCredentials();
  if (!session) return failure(null);
  try {
    const response = await axios.post(
      `${session.urlColegio}/punches/liveness/session`,
      {},
      {
        headers: { Authorization: `Bearer ${session.token}`, platform: "App" },
        timeout: LIVENESS_SESSION_TIMEOUT_MS,
      },
    );
    const result = parseLivenessSessionResponse(response.data);
    if (!result.ok) {
      console.warn(
        "[tabletpunch] createLivenessSession:",
        describeFailedBody(response.status, response.data),
      );
    }
    return result;
  } catch (error: any) {
    console.warn("[tabletpunch] createLivenessSession:", describeRequestError(error));
    return failure(error?.response?.data?.message);
  }
}

export interface TabletSchoolUser {
  id: number;
  code: string | null;
  user: { id: number; fullName: string };
  role: { id: number; name: string };
  photourl: string | null;
  isActive: boolean;
  settings?: Record<string, unknown>;
  punchOpen?: boolean;
  dateOpen?: string | null;
}

export interface TabletIdentifyResponse {
  schoolUser: TabletSchoolUser;
  userSchedules: UserSchedule[];
  punchesToday: PunchEvent[];
  permissionsToday: UserDayPermission[];
  openDayEvents: PunchEvent[];
}

export interface TabletPunchRequest {
  type: string;
  schoolUserId: number;
  sessionId: string;
  latitude?: number;
  longitude?: number;
  schedule: unknown;
  tagId?: number;
}

export type TabletPunchResponse = PunchEvent;

export type IdentifyByLivenessResult =
  | {
      ok: true;
      identity: TabletIdentifyResponse;
      referenceImageBase64: string | null;
      livenessPassed: boolean;
    }
  | { ok: false; kind: "attempt" | "unavailable"; message: string };

export type PunchTabletResult =
  | { ok: true; event: TabletPunchResponse }
  | { ok: false; kind: "attempt" | "liveness" | "message" | "unavailable"; message: string };

export const IDENTIFY_ERROR = "No se pudo verificar la identidad.";
export const PUNCH_ERROR = "No se pudo registrar el ponche.";
export const PUNCH_UNAVAILABLE_ERROR = "No se pudo registrar el ponche. Revisa la conexión e inténtalo de nuevo.";
export const PUNCH_OUT_OF_AREA_MESSAGE = "La tableta está fuera del área permitida. Comunícate con el administrador.";
export const PUNCH_SESSION_USED_MESSAGE = "La verificación facial ya fue utilizada. Intente nuevamente.";

const TABLET_REQUEST_TIMEOUT_MS = 20_000;

const IDENTIFY_NO_MATCH_MESSAGES = new Set([
  "No se detectó ningún rostro en la imagen o no se encontró coincidencia.",
  "No se encontró una coincidencia válida con el umbral mínimo requerido.",
  "El usuario encontrado no es válido.",
  "No se pudo identificar el usuario.",
  "Usuario no encontrado o inactivo",
]);

const PUNCH_FACE_MISMATCH_MESSAGE = "No se reconoció a la persona. Intente nuevamente.";
const PUNCH_LIVENESS_FAILED_MESSAGE =
  "No se pudo confirmar que sea una persona presente. Intente nuevamente.";

export function classifyPunchFailure(
  message: unknown,
): "attempt" | "liveness" | "message" | "unavailable" {
  if (typeof message !== "string") return "message";
  if (message === PUNCH_FACE_MISMATCH_MESSAGE) return "attempt";
  if (message === PUNCH_LIVENESS_FAILED_MESSAGE) return "liveness";
  return message === PUNCH_SESSION_USED_MESSAGE ? "unavailable" : "message";
}

export function classifyIdentifyFailure(message: unknown): "attempt" | "unavailable" {
  return typeof message === "string" && IDENTIFY_NO_MATCH_MESSAGES.has(message)
    ? "attempt"
    : "unavailable";
}

export function parseIdentifyResponse(body: unknown): IdentifyByLivenessResult {
  if (!isRecord(body) || body.success !== true) {
    const message = isRecord(body) ? body.message : null;
    return {
      ok: false,
      kind: classifyIdentifyFailure(message),
      message: readTaskrMessage(message, IDENTIFY_ERROR),
    };
  }
  const data = isRecord(body.data) ? body.data : {};
  const schoolUser = data.schoolUser;
  if (
    !isRecord(schoolUser) ||
    typeof schoolUser.id !== "number" ||
    !isRecord(schoolUser.user) ||
    !isText(schoolUser.user.fullName) ||
    !isRecord(schoolUser.role)
  ) {
    return { ok: false, kind: "unavailable", message: IDENTIFY_ERROR };
  }
  return {
    ok: true,
    identity: {
      schoolUser: schoolUser as unknown as TabletSchoolUser,
      userSchedules: Array.isArray(data.userSchedules) ? data.userSchedules : [],
      punchesToday: Array.isArray(data.punchesToday) ? data.punchesToday : [],
      permissionsToday: Array.isArray(data.permissionsToday) ? data.permissionsToday : [],
      openDayEvents: Array.isArray(data.openDayEvents) ? data.openDayEvents : [],
    },
    referenceImageBase64: isText(data.referenceImageBase64) ? data.referenceImageBase64 : null,
    livenessPassed: data.livenessPassed !== false,
  };
}

export function parsePunchResponse(body: unknown): PunchTabletResult {
  if (!isRecord(body) || typeof body.success !== "boolean") {
    return { ok: false, kind: "unavailable", message: PUNCH_UNAVAILABLE_ERROR };
  }
  if (!body.success) {
    return {
      ok: false,
      kind: classifyPunchFailure(body.message),
      message: readTaskrMessage(body.message, PUNCH_ERROR),
    };
  }
  const event = body.data;
  if (!isRecord(event) || typeof event.id !== "number") {
    return { ok: false, kind: "unavailable", message: PUNCH_UNAVAILABLE_ERROR };
  }
  if (event.status === "Error de Imagen") {
    return {
      ok: false,
      kind: body.message === PUNCH_LIVENESS_FAILED_MESSAGE ? "liveness" : "attempt",
      message: readTaskrMessage(body.message, PUNCH_ERROR),
    };
  }
  if (event.status === "Fuera de área") {
    return { ok: false, kind: "message", message: PUNCH_OUT_OF_AREA_MESSAGE };
  }
  return {
    ok: true,
    event: {
      ...(event as unknown as TabletPunchResponse),
      status: typeof event.status === "string" ? event.status : "",
    },
  };
}

export interface ChooseSchoolSnapshot {
  settings: Record<string, unknown> | null;
  holiday: TodayHoliday | null;
}

export function readChooseSchoolSnapshot(body: unknown): ChooseSchoolSnapshot | null {
  if (!isRecord(body) || body.success !== true) return null;
  const school = isRecord(body.data) && isRecord(body.data.school) ? body.data.school : body.school;
  return {
    settings: isRecord(school) && isRecord(school.settings) ? school.settings : null,
    holiday: buildTodayHoliday(body.data),
  };
}

export function toImageDataUri(base64: string): string {
  const mime = base64.startsWith("iVBOR") ? "image/png" : "image/jpeg";
  return `data:${mime};base64,${base64}`;
}

async function postTablet(
  path: string,
  body: object,
  signal?: AbortSignal,
): Promise<{ status: unknown; data: unknown }> {
  const session = await getTabletSessionCredentials();
  if (!session) throw new Error("sin sesión");
  const response = await axios.post(`${session.urlColegio}${path}`, body, {
    headers: { Authorization: `Bearer ${session.token}`, platform: "App" },
    timeout: TABLET_REQUEST_TIMEOUT_MS,
    signal,
  });
  return { status: response.status, data: response.data };
}

export async function identifyByLiveness(
  sessionId: string,
  signal?: AbortSignal,
): Promise<IdentifyByLivenessResult> {
  try {
    const response = await postTablet("/punches/admin/user/photo", { sessionId }, signal);
    const result = parseIdentifyResponse(response.data);
    if (!result.ok && result.kind === "unavailable") {
      console.warn(
        "[tabletpunch] identifyByLiveness:",
        describeFailedBody(response.status, response.data),
      );
    }
    return result;
  } catch (error: any) {
    console.warn("[tabletpunch] identifyByLiveness:", describeRequestError(error));
    return {
      ok: false,
      kind: "unavailable",
      message: readTaskrMessage(error?.response?.data?.message, IDENTIFY_ERROR),
    };
  }
}

export async function punchTablet(
  payload: TabletPunchRequest,
  signal?: AbortSignal,
): Promise<PunchTabletResult> {
  try {
    const response = await postTablet("/punches/tablet", payload, signal);
    const result = parsePunchResponse(response.data);
    if (!result.ok && result.kind === "unavailable") {
      console.warn("[tabletpunch] punchTablet:", describeFailedBody(response.status, response.data));
    }
    return result;
  } catch (error: any) {
    console.warn("[tabletpunch] punchTablet:", describeRequestError(error));
    return {
      ok: false,
      kind: "unavailable",
      message: readTaskrMessage(error?.response?.data?.message, PUNCH_UNAVAILABLE_ERROR),
    };
  }
}
