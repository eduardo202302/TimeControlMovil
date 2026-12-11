/// <reference types="jest" />
import axios from "axios";
import { useSchoolStore } from "../../../store/useSchoolStore";
import {
  createLivenessSession,
  LIVENESS_SESSION_ERROR,
  parseLivenessCredentials,
  parseLivenessSessionResponse,
} from "../tabletPunchApi";

jest.mock("../storage", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("axios");

const mockedPost = axios.post as unknown as jest.Mock;

const CREDENTIALS = {
  accessKeyId: "AKIA",
  secretAccessKey: "secret",
  sessionToken: "token",
  expiration: "2026-12-10T15:00:00.000Z",
};

const OK_BODY = {
  success: true,
  message: "Sesión de verificación facial creada",
  data: { sessionId: "sess-1", region: "us-east-1", credentials: CREDENTIALS },
};

const FAILED = { ok: false, sessionId: null, region: null, credentials: null };

describe("parseLivenessCredentials", () => {
  it("las cuatro claves como texto → credenciales", () => {
    expect(parseLivenessCredentials({ ...CREDENTIALS, extra: 1 })).toEqual(CREDENTIALS);
  });

  it.each([
    ["null", null],
    ["arreglo", []],
    ["sin sessionToken", { ...CREDENTIALS, sessionToken: undefined }],
    ["expiration vacía", { ...CREDENTIALS, expiration: "" }],
    ["accessKeyId numérico", { ...CREDENTIALS, accessKeyId: 1 }],
  ])("%s → null", (_label, raw) => {
    expect(parseLivenessCredentials(raw)).toBeNull();
  });
});

describe("parseLivenessSessionResponse", () => {
  it("success true con credenciales → ok con sessionId, region, credentials y message", () => {
    expect(parseLivenessSessionResponse(OK_BODY)).toEqual({
      ok: true,
      sessionId: "sess-1",
      region: "us-east-1",
      credentials: CREDENTIALS,
      message: "Sesión de verificación facial creada",
    });
  });

  it("success false → ok false con el message del API", () => {
    expect(
      parseLivenessSessionResponse({
        success: false,
        message: "La prueba de vida no está habilitada para esta compañía.",
        data: {},
      }),
    ).toEqual({ ...FAILED, message: "La prueba de vida no está habilitada para esta compañía." });
  });

  it("success false con message objeto → texto de respaldo", () => {
    expect(
      parseLivenessSessionResponse({ success: false, message: { name: "AccessDenied" }, data: {} }),
    ).toEqual({ ...FAILED, message: LIVENESS_SESSION_ERROR });
  });

  it("credentials null (sin LIVENESS_ROLE_ARN) → ok false", () => {
    expect(
      parseLivenessSessionResponse({ ...OK_BODY, data: { ...OK_BODY.data, credentials: null } }),
    ).toEqual({ ...FAILED, message: LIVENESS_SESSION_ERROR });
  });

  it("sin sessionId o region → ok false", () => {
    expect(
      parseLivenessSessionResponse({ ...OK_BODY, data: { ...OK_BODY.data, sessionId: null } }).ok,
    ).toBe(false);
    expect(
      parseLivenessSessionResponse({ ...OK_BODY, data: { ...OK_BODY.data, region: "" } }).ok,
    ).toBe(false);
  });

  it.each([
    ["null", null],
    ["texto", "<html>"],
    ["success ausente", { data: OK_BODY.data }],
  ])("cuerpo %s → ok false", (_label, body) => {
    expect(parseLivenessSessionResponse(body)).toEqual({ ...FAILED, message: LIVENESS_SESSION_ERROR });
  });

  it("success true sin message → message vacío", () => {
    const result = parseLivenessSessionResponse({ ...OK_BODY, message: undefined });
    expect(result.ok).toBe(true);
    expect(result.message).toBe("");
  });
});

describe("createLivenessSession", () => {
  beforeEach(() => {
    mockedPost.mockReset();
    useSchoolStore.setState({ token: "jwt", urlColegio: "https://api.test" });
  });

  it("POST con Authorization y platform App → resultado parseado", async () => {
    mockedPost.mockResolvedValue({ data: OK_BODY });
    const result = await createLivenessSession();
    expect(mockedPost).toHaveBeenCalledWith(
      "https://api.test/punches/liveness/session",
      {},
      expect.objectContaining({ headers: { Authorization: "Bearer jwt", platform: "App" } }),
    );
    expect(result.ok).toBe(true);
  });

  it("sin token en el store → ok false sin llamar al API", async () => {
    useSchoolStore.setState({ token: null });
    expect(await createLivenessSession()).toEqual({ ...FAILED, message: LIVENESS_SESSION_ERROR });
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it("error HTTP con message texto → ese message", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    mockedPost.mockRejectedValue({ message: "401", response: { data: { message: "Invalid token" } } });
    expect(await createLivenessSession()).toEqual({ ...FAILED, message: "Invalid token" });
  });

  it("error de red → texto de respaldo", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    mockedPost.mockRejectedValue(new Error("Network Error"));
    expect(await createLivenessSession()).toEqual({ ...FAILED, message: LIVENESS_SESSION_ERROR });
  });
});
