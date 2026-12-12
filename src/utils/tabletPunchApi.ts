import axios from "axios";
import { useSchoolStore } from "../../store/useSchoolStore";
import type { UserSchedule } from "../../types/typeStore/SchoolStoreType";
import type { PunchEvent } from "./punchRules";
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

export async function createLivenessSession(): Promise<CreateLivenessSessionResult> {
  const { token, urlColegio } = useSchoolStore.getState();
  if (!token || !urlColegio) return failure(null);
  try {
    const response = await axios.post(
      `${urlColegio}/punches/liveness/session`,
      {},
      {
        headers: { Authorization: `Bearer ${token}`, platform: "App" },
        timeout: LIVENESS_SESSION_TIMEOUT_MS,
      },
    );
    return parseLivenessSessionResponse(response.data);
  } catch (error: any) {
    console.warn("createLivenessSession:", error?.message ?? "error desconocido");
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
}

export interface TabletIdentifyResponse {
  schoolUser: TabletSchoolUser;
  userSchedules: UserSchedule[];
  punchesToday: PunchEvent[];
}

export interface TabletPunchRequest {
  type: string;
  schoolUserId: number;
  sessionId: string;
  latitude: number;
  longitude: number;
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
  | { ok: false; kind: "attempt" | "message" | "unavailable"; message: string };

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

const PUNCH_FACE_MISMATCH_MESSAGES = new Set([
  "No se reconoció a la persona. Intente nuevamente.",
  "No se pudo confirmar que sea una persona presente. Intente nuevamente.",
]);

export function classifyPunchFailure(message: unknown): "attempt" | "message" | "unavailable" {
  if (typeof message !== "string") return "message";
  if (PUNCH_FACE_MISMATCH_MESSAGES.has(message)) return "attempt";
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
    return { ok: false, kind: "attempt", message: readTaskrMessage(body.message, PUNCH_ERROR) };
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

export function toImageDataUri(base64: string): string {
  const mime = base64.startsWith("iVBOR") ? "image/png" : "image/jpeg";
  return `data:${mime};base64,${base64}`;
}

async function postTablet(path: string, body: object, signal?: AbortSignal): Promise<unknown> {
  const { token, urlColegio } = useSchoolStore.getState();
  if (!token || !urlColegio) throw new Error("sin sesión");
  const response = await axios.post(`${urlColegio}${path}`, body, {
    headers: { Authorization: `Bearer ${token}`, platform: "App" },
    timeout: TABLET_REQUEST_TIMEOUT_MS,
    signal,
  });
  return response.data;
}

export async function identifyByLiveness(
  sessionId: string,
  signal?: AbortSignal,
): Promise<IdentifyByLivenessResult> {
  try {
    return parseIdentifyResponse(await postTablet("/punches/admin/user/photo", { sessionId }, signal));
  } catch (error: any) {
    console.warn("[tabletpunch] identifyByLiveness:", error?.message ?? "error desconocido");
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
    return parsePunchResponse(await postTablet("/punches/tablet", payload, signal));
  } catch (error: any) {
    console.warn("[tabletpunch] punchTablet:", error?.message ?? "error desconocido");
    return {
      ok: false,
      kind: "unavailable",
      message: readTaskrMessage(error?.response?.data?.message, PUNCH_UNAVAILABLE_ERROR),
    };
  }
}
