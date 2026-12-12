/// <reference types="jest" />
import axios from "axios";
import { useSchoolStore } from "../../../store/useSchoolStore";
import {
  classifyIdentifyFailure,
  classifyPunchFailure,
  createLivenessSession,
  identifyByLiveness,
  IDENTIFY_ERROR,
  LIVENESS_SESSION_ERROR,
  parseIdentifyResponse,
  parseLivenessCredentials,
  parseLivenessSessionResponse,
  parsePunchResponse,
  PUNCH_ERROR,
  PUNCH_OUT_OF_AREA_MESSAGE,
  PUNCH_SESSION_USED_MESSAGE,
  PUNCH_UNAVAILABLE_ERROR,
  punchTablet,
  toImageDataUri,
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

const SCHOOL_USER = {
  id: 1042,
  code: null,
  user: { id: 2042, fullName: "María Fernández" },
  role: { id: 7, name: "Supervisora" },
  photourl: "school_1/user/foto.jpg",
  isActive: true,
  settings: { isApplyLunch: true },
  punchOpen: false,
  dateOpen: null,
};

const IDENTIFY_BODY = {
  success: true,
  message: "Usuario encontrado exitosamente",
  data: {
    schoolUser: SCHOOL_USER,
    userSchedules: [{ id: 1, weekDay: "lunes" }],
    punchesToday: [{ id: 9, type: "InicioJornada", status: "A Tiempo", createdDate: "2026-12-11 08:00:00" }],
    permissionsToday: [],
    openDayEvents: [],
    referenceImageBase64: "/9j/4AAQ",
    livenessPassed: true,
  },
};

describe("classifyIdentifyFailure", () => {
  it.each([
    "No se detectó ningún rostro en la imagen o no se encontró coincidencia.",
    "No se encontró una coincidencia válida con el umbral mínimo requerido.",
    "El usuario encontrado no es válido.",
    "No se pudo identificar el usuario.",
    "Usuario no encontrado o inactivo",
  ])("sin coincidencia → attempt: %s", (message) => {
    expect(classifyIdentifyFailure(message)).toBe("attempt");
  });

  it.each([
    "Error en el servicio de reconocimiento facial. Por favor, intente nuevamente.",
    "Error técnico en el reconocimiento facial. Por favor, intente nuevamente.",
    "La prueba de vida no está habilitada para esta compañía.",
    "La verificación facial expiró. Intente nuevamente.",
    "La verificación facial aún no termina.",
    "La verificación facial no se completó. Intente nuevamente.",
    "No se obtuvo la imagen de la verificación. Intente nuevamente.",
  ])("servicio, sesión o liveness → unavailable: %s", (message) => {
    expect(classifyIdentifyFailure(message)).toBe("unavailable");
  });

  it.each([null, undefined, {}, 500])("message no texto → unavailable (%p)", (message) => {
    expect(classifyIdentifyFailure(message)).toBe("unavailable");
  });
});

describe("parseIdentifyResponse", () => {
  it("success true → identidad, settings del usuario y base64 aparte", () => {
    expect(parseIdentifyResponse(IDENTIFY_BODY)).toEqual({
      ok: true,
      identity: {
        schoolUser: SCHOOL_USER,
        userSchedules: IDENTIFY_BODY.data.userSchedules,
        punchesToday: IDENTIFY_BODY.data.punchesToday,
      },
      referenceImageBase64: "/9j/4AAQ",
      livenessPassed: true,
    });
  });

  it("livenessPassed false → se conserva false", () => {
    const body = { ...IDENTIFY_BODY, data: { ...IDENTIFY_BODY.data, livenessPassed: false } };
    expect(parseIdentifyResponse(body)).toMatchObject({ ok: true, livenessPassed: false });
  });

  it("sin referenceImageBase64 ni livenessPassed → null y true; arreglos ausentes → []", () => {
    const result = parseIdentifyResponse({ success: true, data: { schoolUser: SCHOOL_USER } });
    expect(result).toEqual({
      ok: true,
      identity: { schoolUser: SCHOOL_USER, userSchedules: [], punchesToday: [] },
      referenceImageBase64: null,
      livenessPassed: true,
    });
  });

  it("success false sin coincidencia → attempt con el message", () => {
    expect(
      parseIdentifyResponse({ success: false, message: "Usuario no encontrado o inactivo", data: {} }),
    ).toEqual({ ok: false, kind: "attempt", message: "Usuario no encontrado o inactivo" });
  });

  it("success false de servicio → unavailable", () => {
    const message = "La verificación facial expiró. Intente nuevamente.";
    expect(parseIdentifyResponse({ success: false, message, data: {} })).toEqual({
      ok: false,
      kind: "unavailable",
      message,
    });
  });

  it("message objeto → unavailable con texto de respaldo", () => {
    expect(parseIdentifyResponse({ success: false, message: {}, data: {} })).toEqual({
      ok: false,
      kind: "unavailable",
      message: IDENTIFY_ERROR,
    });
  });

  it.each([
    ["cuerpo null", null],
    ["sin schoolUser", { success: true, data: {} }],
    ["id texto", { success: true, data: { schoolUser: { ...SCHOOL_USER, id: "1" } } }],
    ["sin fullName", { success: true, data: { schoolUser: { ...SCHOOL_USER, user: {} } } }],
    ["role null", { success: true, data: { schoolUser: { ...SCHOOL_USER, role: null } } }],
  ])("%s → unavailable", (_label, body) => {
    expect(parseIdentifyResponse(body)).toMatchObject({ ok: false, kind: "unavailable" });
  });
});

describe("classifyPunchFailure", () => {
  it.each([
    "No se reconoció a la persona. Intente nuevamente.",
    "No se pudo confirmar que sea una persona presente. Intente nuevamente.",
  ])("cara que no coincide → attempt: %s", (message) => {
    expect(classifyPunchFailure(message)).toBe("attempt");
  });

  it("sessionId ya usado → unavailable", () => {
    expect(PUNCH_SESSION_USED_MESSAGE).toBe("La verificación facial ya fue utilizada. Intente nuevamente.");
    expect(classifyPunchFailure(PUNCH_SESSION_USED_MESSAGE)).toBe("unavailable");
  });

  it.each([
    "Debe existir una jornada activa (normal, adicional o fuera de horario) antes de InicioBreak",
    "La verificación facial expiró. Intente nuevamente.",
    {},
    null,
  ])("otros → message (%p)", (message) => {
    expect(classifyPunchFailure(message)).toBe("message");
  });
});

describe("parsePunchResponse", () => {
  const EVENT = { id: 77, type: "InicioJornada", status: "Tardanza", createdDate: "2026-12-11 08:12:00" };

  it("success true → evento completo", () => {
    expect(parsePunchResponse({ success: true, message: "Successfully Created Punch Event", data: EVENT })).toEqual({
      ok: true,
      event: EVENT,
    });
  });

  it("status null → texto vacío", () => {
    expect(parsePunchResponse({ success: true, data: { ...EVENT, status: null } })).toEqual({
      ok: true,
      event: { ...EVENT, status: "" },
    });
  });

  it("Error de Imagen → attempt con el message", () => {
    const message = "No se pudo confirmar que sea una persona presente. Intente nuevamente.";
    expect(
      parsePunchResponse({ success: true, message, data: { ...EVENT, status: "Error de Imagen" } }),
    ).toEqual({ ok: false, kind: "attempt", message });
  });

  it("Fuera de área → message sin intento", () => {
    expect(
      parsePunchResponse({ success: true, message: "ok", data: { ...EVENT, status: "Fuera de área" } }),
    ).toEqual({ ok: false, kind: "message", message: PUNCH_OUT_OF_AREA_MESSAGE });
    expect(PUNCH_OUT_OF_AREA_MESSAGE).toBe(
      "La tableta está fuera del área permitida. Comunícate con el administrador.",
    );
  });

  it("success false → message con el texto del API, o respaldo si no es texto", () => {
    const message = "Ya existe un InicioBreak activo. Debe cerrarlo antes de iniciar otro.";
    expect(parsePunchResponse({ success: false, message, data: {} })).toEqual({
      ok: false,
      kind: "message",
      message,
    });
    expect(parsePunchResponse({ success: false, message: {}, data: {} })).toEqual({
      ok: false,
      kind: "message",
      message: PUNCH_ERROR,
    });
  });

  it("success false de cara o de sesión usada → attempt / unavailable con el texto del API", () => {
    const mismatch = "No se reconoció a la persona. Intente nuevamente.";
    expect(parsePunchResponse({ success: false, message: mismatch, data: {} })).toEqual({
      ok: false,
      kind: "attempt",
      message: mismatch,
    });
    expect(parsePunchResponse({ success: false, message: PUNCH_SESSION_USED_MESSAGE, data: {} })).toEqual({
      ok: false,
      kind: "unavailable",
      message: PUNCH_SESSION_USED_MESSAGE,
    });
  });

  it.each([
    ["null", null],
    ["texto", "<html>"],
    ["success ausente", { data: EVENT }],
    ["success true sin evento", { success: true, data: {} }],
  ])("cuerpo %s → unavailable", (_label, body) => {
    expect(parsePunchResponse(body)).toEqual({
      ok: false,
      kind: "unavailable",
      message: PUNCH_UNAVAILABLE_ERROR,
    });
  });
});

describe("toImageDataUri", () => {
  it("JPEG, PNG y desconocido como jpeg", () => {
    expect(toImageDataUri("/9j/4AAQ")).toBe("data:image/jpeg;base64,/9j/4AAQ");
    expect(toImageDataUri("iVBORw0K")).toBe("data:image/png;base64,iVBORw0K");
    expect(toImageDataUri("R0lGOD")).toBe("data:image/jpeg;base64,R0lGOD");
  });
});

describe("identifyByLiveness / punchTablet", () => {
  const PAYLOAD = {
    type: "InicioJornada",
    schoolUserId: 1042,
    sessionId: "sess-1",
    latitude: 18.47,
    longitude: -69.9,
    schedule: null,
  };

  beforeEach(() => {
    mockedPost.mockReset();
    jest.spyOn(console, "warn").mockImplementation(() => {});
    useSchoolStore.setState({ token: "jwt", urlColegio: "https://api.test" });
  });

  it("identify: POST con sessionId, headers, timeout y signal", async () => {
    mockedPost.mockResolvedValue({ data: IDENTIFY_BODY });
    const signal = new AbortController().signal;
    const result = await identifyByLiveness("sess-1", signal);
    expect(mockedPost).toHaveBeenCalledWith(
      "https://api.test/punches/admin/user/photo",
      { sessionId: "sess-1" },
      expect.objectContaining({
        headers: { Authorization: "Bearer jwt", platform: "App" },
        timeout: expect.any(Number),
        signal,
      }),
    );
    expect(result.ok).toBe(true);
  });

  it("ponche: POST /punches/tablet con el payload tal cual, sin status", async () => {
    mockedPost.mockResolvedValue({ data: { success: true, data: { id: 1, status: "A Tiempo" } } });
    const signal = new AbortController().signal;
    await punchTablet(PAYLOAD, signal);
    expect(mockedPost).toHaveBeenCalledWith(
      "https://api.test/punches/tablet",
      PAYLOAD,
      expect.objectContaining({ signal }),
    );
    expect(mockedPost.mock.calls[0][1]).not.toHaveProperty("status");
  });

  it("red o timeout → unavailable", async () => {
    mockedPost.mockRejectedValue(new Error("timeout of 20000ms exceeded"));
    expect(await identifyByLiveness("sess-1")).toEqual({
      ok: false,
      kind: "unavailable",
      message: IDENTIFY_ERROR,
    });
    expect(await punchTablet(PAYLOAD)).toEqual({
      ok: false,
      kind: "unavailable",
      message: PUNCH_UNAVAILABLE_ERROR,
    });
  });

  it("sin token → unavailable sin llamar al API", async () => {
    useSchoolStore.setState({ token: null });
    expect((await identifyByLiveness("sess-1")).ok).toBe(false);
    expect(await punchTablet(PAYLOAD)).toMatchObject({ ok: false, kind: "unavailable" });
    expect(mockedPost).not.toHaveBeenCalled();
  });
});
