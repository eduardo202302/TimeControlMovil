/// <reference types="jest" />
import axios from "axios";
import { useSchoolStore } from "../../../store/useSchoolStore";
import {
  classifyIdentifyFailure,
  classifyPunchFailure,
  createLivenessSession,
  describeFailedBody,
  describeRequestError,
  getTabletSessionCredentials,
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
  readChooseSchoolSnapshot,
  sanitizeLogText,
  toImageDataUri,
} from "../tabletPunchApi";
import * as Storage from "../storage";

jest.mock("../storage", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("axios");

const mockedPost = axios.post as unknown as jest.Mock;
const mockedGetItem = Storage.getItemAsync as unknown as jest.Mock;

/** SecureStore simulado para un solo test (por defecto devuelve null). */
const secureStoreWith = (values: Record<string, string>) =>
  mockedGetItem.mockImplementation(async (key: string) => values[key] ?? null);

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
    mockedGetItem.mockImplementation(async () => null);
    jest.spyOn(console, "warn").mockImplementation(() => {});
    useSchoolStore.setState({ token: "jwt", urlColegio: "https://api.test" });
  });

  it("logout → login: store sin token, SecureStore con el nuevo → lo usa (leído en la llamada)", async () => {
    useSchoolStore.setState({ token: null });
    secureStoreWith({ token: "jwt-nuevo" });
    mockedPost.mockResolvedValue({ status: 200, data: OK_BODY });
    expect((await createLivenessSession()).ok).toBe(true);
    expect(mockedPost.mock.calls[0][2].headers.Authorization).toBe("Bearer jwt-nuevo");

    // Cambia la compañía/servidor en el store: la siguiente llamada lo toma.
    useSchoolStore.setState({ token: "jwt-2", urlColegio: "https://otra.test" });
    await createLivenessSession();
    expect(mockedPost.mock.calls[1][0]).toBe("https://otra.test/punches/liveness/session");
    expect(mockedPost.mock.calls[1][2].headers.Authorization).toBe("Bearer jwt-2");
  });

  it("success false → log con HTTP, success y message del servidor", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    mockedPost.mockResolvedValue({ status: 200, data: { success: false, message: "Sin cupo" } });
    expect((await createLivenessSession()).ok).toBe(false);
    expect(warn).toHaveBeenCalledWith(
      "[tabletpunch] createLivenessSession:",
      'HTTP 200 · success=false · servidor: "Sin cupo"',
    );
  });

  it("error HTTP → log con code, status y message, sin token", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    mockedPost.mockRejectedValue({
      code: "ERR_BAD_REQUEST",
      message: "Request failed with status code 401",
      response: { status: 401, data: { message: "Invalid token" } },
      config: { headers: { Authorization: "Bearer jwt" } },
    });
    warn.mockClear();
    await createLivenessSession();
    const line = String(warn.mock.calls[0][1]);
    expect(line).toContain("code=ERR_BAD_REQUEST");
    expect(line).toContain("HTTP 401");
    expect(line).toContain('servidor: "Invalid token"');
    expect(line).not.toContain("jwt");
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

  it("sin token en el store ni en SecureStore → ok false sin llamar al API", async () => {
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
        permissionsToday: [],
        openDayEvents: [],
      },
      referenceImageBase64: "/9j/4AAQ",
      livenessPassed: true,
    });
  });

  it("jornada abierta y permisos del día → se conservan", () => {
    const openDayEvents = [
      { id: 3, type: "InicioJornada", status: "A Tiempo", createdDate: "2026-12-10 08:00:00" },
    ];
    const permissionsToday = [{ id: 7, fromTime: "08:00", toTime: "10:00" }];
    const schoolUser = { ...SCHOOL_USER, punchOpen: true, dateOpen: "2026-12-10 08:00:00" };
    const result = parseIdentifyResponse({
      ...IDENTIFY_BODY,
      data: { ...IDENTIFY_BODY.data, schoolUser, openDayEvents, permissionsToday },
    });
    expect(result).toMatchObject({
      ok: true,
      identity: { schoolUser, openDayEvents, permissionsToday },
    });
  });

  it("permissionsToday u openDayEvents que no son arreglo → []", () => {
    const result = parseIdentifyResponse({
      ...IDENTIFY_BODY,
      data: { ...IDENTIFY_BODY.data, permissionsToday: null, openDayEvents: {} },
    });
    expect(result).toMatchObject({ ok: true, identity: { permissionsToday: [], openDayEvents: [] } });
  });

  it("livenessPassed false → se conserva false", () => {
    const body = { ...IDENTIFY_BODY, data: { ...IDENTIFY_BODY.data, livenessPassed: false } };
    expect(parseIdentifyResponse(body)).toMatchObject({ ok: true, livenessPassed: false });
  });

  it("sin referenceImageBase64 ni livenessPassed → null y true; arreglos ausentes → []", () => {
    const result = parseIdentifyResponse({ success: true, data: { schoolUser: SCHOOL_USER } });
    expect(result).toEqual({
      ok: true,
      identity: {
        schoolUser: SCHOOL_USER,
        userSchedules: [],
        punchesToday: [],
        permissionsToday: [],
        openDayEvents: [],
      },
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
  it("cara que no coincide → attempt", () => {
    expect(classifyPunchFailure("No se reconoció a la persona. Intente nuevamente.")).toBe("attempt");
  });

  it("prueba de vida fallida → liveness", () => {
    expect(
      classifyPunchFailure("No se pudo confirmar que sea una persona presente. Intente nuevamente."),
    ).toBe("liveness");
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

  it("Error de Imagen por prueba de vida → liveness con el message", () => {
    const message = "No se pudo confirmar que sea una persona presente. Intente nuevamente.";
    expect(
      parsePunchResponse({ success: true, message, data: { ...EVENT, status: "Error de Imagen" } }),
    ).toEqual({ ok: false, kind: "liveness", message });
  });

  it("Error de Imagen con otro message → attempt", () => {
    const message = "No se reconoció a la persona. Intente nuevamente.";
    expect(
      parsePunchResponse({ success: true, message, data: { ...EVENT, status: "Error de Imagen" } }),
    ).toEqual({ ok: false, kind: "attempt", message });
    expect(
      parsePunchResponse({ success: true, message: {}, data: { ...EVENT, status: "Error de Imagen" } }),
    ).toEqual({ ok: false, kind: "attempt", message: PUNCH_ERROR });
  });

  it("success false de prueba de vida → liveness", () => {
    const message = "No se pudo confirmar que sea una persona presente. Intente nuevamente.";
    expect(parsePunchResponse({ success: false, message, data: {} })).toEqual({
      ok: false,
      kind: "liveness",
      message,
    });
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
    mockedGetItem.mockImplementation(async () => null);
    jest.spyOn(console, "warn").mockImplementation(() => {});
    useSchoolStore.setState({ token: "jwt", urlColegio: "https://api.test" });
  });

  it("store sin token → usa el de SecureStore", async () => {
    useSchoolStore.setState({ token: null });
    secureStoreWith({ token: "jwt-nuevo" });
    mockedPost.mockResolvedValue({ data: IDENTIFY_BODY });
    expect((await identifyByLiveness("sess-1")).ok).toBe(true);
    expect(mockedPost.mock.calls[0][2].headers.Authorization).toBe("Bearer jwt-nuevo");
  });

  it("unavailable por respuesta → log con status y message; attempt no se loguea aquí", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    mockedPost.mockResolvedValue({ status: 200, data: { success: false, message: "Falla interna" } });
    await identifyByLiveness("sess-1");
    expect(warn).toHaveBeenCalledWith(
      "[tabletpunch] identifyByLiveness:",
      'HTTP 200 · success=false · servidor: "Falla interna"',
    );
    warn.mockClear();
    mockedPost.mockResolvedValue({
      status: 200,
      data: { success: false, message: "No se pudo identificar el usuario." },
    });
    await identifyByLiveness("sess-1");
    expect(warn).not.toHaveBeenCalled();
  });

  it("ponche: red caída → log con code y sin respuesta HTTP", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    mockedPost.mockRejectedValue({ code: "ERR_NETWORK", message: "Network Error" });
    await punchTablet(PAYLOAD);
    expect(warn).toHaveBeenCalledWith(
      "[tabletpunch] punchTablet:",
      'code=ERR_NETWORK · sin respuesta HTTP · error: "Network Error"',
    );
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

describe("getTabletSessionCredentials", () => {
  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    mockedGetItem.mockImplementation(async () => null);
  });

  it("store primero; SecureStore solo para lo que falta", async () => {
    useSchoolStore.setState({ token: "jwt", urlColegio: "https://api.test" });
    secureStoreWith({ token: "otro", urlColegio: "https://otro.test" });
    expect(await getTabletSessionCredentials()).toEqual({ token: "jwt", urlColegio: "https://api.test" });
    useSchoolStore.setState({ token: null, urlColegio: null });
    expect(await getTabletSessionCredentials()).toEqual({ token: "otro", urlColegio: "https://otro.test" });
  });

  it("sin token en ningún lado → null y log sin valores", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    useSchoolStore.setState({ token: null, urlColegio: "https://api.test" });
    expect(await getTabletSessionCredentials()).toBeNull();
    expect(warn).toHaveBeenCalledWith("[tabletpunch] sin sesión:", "token falta, servidor ok");
  });

  it("SecureStore lanza → null", async () => {
    useSchoolStore.setState({ token: null, urlColegio: null });
    mockedGetItem.mockRejectedValue(new Error("keystore"));
    expect(await getTabletSessionCredentials()).toBeNull();
  });
});

describe("logs de error", () => {
  it("sanitizeLogText: oculta Bearer, une líneas y recorta", () => {
    expect(sanitizeLogText("auth Bearer abc.def.ghi falló")).toBe("auth Bearer *** falló");
    expect(sanitizeLogText("a\n  b")).toBe("a b");
    expect(sanitizeLogText("x".repeat(200))).toBe(`${"x".repeat(160)}…`);
    expect(sanitizeLogText("  ")).toBeNull();
    expect(sanitizeLogText(42)).toBeNull();
  });

  it("describeRequestError: code, status y message; tolera cualquier cosa", () => {
    expect(
      describeRequestError({
        code: "ECONNABORTED",
        message: "timeout of 20000ms exceeded",
      }),
    ).toBe('code=ECONNABORTED · sin respuesta HTTP · error: "timeout of 20000ms exceeded"');
    expect(
      describeRequestError({
        code: "ERR_BAD_RESPONSE",
        message: "Request failed with status code 500",
        response: { status: 500, data: { message: "Error interno" } },
      }),
    ).toBe(
      'code=ERR_BAD_RESPONSE · HTTP 500 · servidor: "Error interno" · error: "Request failed with status code 500"',
    );
    expect(describeRequestError(null)).toBe("code=— · sin respuesta HTTP");
    expect(describeRequestError(new Error("sin sesión"))).toBe('code=— · sin respuesta HTTP · error: "sin sesión"');
  });

  it("describeFailedBody: status desconocido y cuerpo no objeto", () => {
    expect(describeFailedBody(undefined, "<html>")).toBe("HTTP ? · cuerpo no es objeto");
    expect(describeFailedBody(200, { success: true })).toBe("HTTP 200 · success=true");
  });
});

describe("readChooseSchoolSnapshot", () => {
  const todayHoliday = { id: 4, name: "Navidad", holidayDate: "2026-12-25T00:00:00.000Z", working: 0 };

  it("settings de data.school (o school en la raíz) y feriado de data.todayHoliday", () => {
    const settings = { isApplyBreak: true };
    expect(
      readChooseSchoolSnapshot({ success: true, data: { school: { settings }, todayHoliday } }),
    ).toEqual({
      settings,
      holiday: { id: 4, name: "Navidad", holidayDate: "2026-12-25", working: false },
    });
    expect(readChooseSchoolSnapshot({ success: true, data: {}, school: { settings } })).toEqual({
      settings,
      holiday: null,
    });
  });

  it("éxito sin settings → settings null; sin éxito o cuerpo inválido → null", () => {
    expect(readChooseSchoolSnapshot({ success: true, data: { school: {} } })).toEqual({
      settings: null,
      holiday: null,
    });
    expect(readChooseSchoolSnapshot({ success: false, data: { school: { settings: {} } } })).toBeNull();
    expect(readChooseSchoolSnapshot(null)).toBeNull();
  });
});

describe("tabletPosition en el store", () => {
  it("logout y clear la borran", () => {
    const position = { coords: { latitude: 18.47, longitude: -69.9 }, at: 1 };
    for (const reset of ["logout", "clear"] as const) {
      useSchoolStore.getState().setTabletPosition(position);
      expect(useSchoolStore.getState().tabletPosition).toBe(position);
      useSchoolStore.getState()[reset]();
      expect(useSchoolStore.getState().tabletPosition).toBeNull();
    }
  });
});
