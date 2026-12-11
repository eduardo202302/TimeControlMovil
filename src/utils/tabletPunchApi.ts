import axios from "axios";
import { useSchoolStore } from "../../store/useSchoolStore";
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
