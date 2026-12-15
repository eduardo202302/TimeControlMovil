import {
  DANGER_TINT_BACKGROUND,
  SUCCESS_TINT_BACKGROUND,
  WARNING_TINT_BACKGROUND,
} from "../../constants/colors";
import {
  MOCK_BREAK_TAGS,
  MOCK_COMPANY_SETTINGS,
  MOCK_SCHOOL_USER,
  MOCK_USER_SCHEDULES,
  MOCK_USER_SETTINGS,
  TABLET_MOCK_SCENARIOS,
  type TabletMockScenarioId,
} from "../../constants/tabletPunchMockData";
import type { TabletIdentifyResponse } from "../tabletPunchApi";
import { getVisiblePunchCategories } from "../punchActionRules";
import { isBreakVisible } from "../punchRules";
import {
  ATTEMPTS_RESET_SECONDS,
  AUTO_RETURN_SECONDS,
  BLOCKED_MESSAGE,
  BREAK_TAGS_UNAVAILABLE_MESSAGE,
  buildTabletPunchInput,
  CAMERA_RELEASE_MS,
  CAMERA_RELEASE_NOT_READY_MS,
  canReturnToIdle,
  canStartRecognition,
  classifyLivenessError,
  describeNoTabletAction,
  formatAttempt,
  formatOpenDayMessage,
  formatPersonMeta,
  formatRDClock,
  formatRDLongDate,
  formatRDMarkedDay,
  FRAME_CAPTURE_TIMEOUT_MS,
  FRAME_FADE_MS,
  formatRemainingAttempts,
  formatTabletHolidayNotice,
  getAttemptNumber,
  getHandoffStage,
  getCapturePhase,
  getCaptureSteps,
  canAskTabletPermissions,
  getCameraAccess,
  getCameraPaneTap,
  getFailedAttemptMessage,
  getMissingTabletPermissions,
  ROTATION_NOT_SUPPORTED_CODE,
  ROTATION_NOT_SUPPORTED_MESSAGE,
  getAppOrientationLock,
  getTabletPunchOrientation,
  isTabletScreen,
  PERMISSIONS_READ_TIMEOUT_MS,
  shouldPromptLocationOnEnter,
  KIOSK_EXIT_HOLD_MS,
  LIVENESS_FAILED_MESSAGE,
  getCameraWaitMs,
  getIdleBand,
  getPreviewReleaseMs,
  getReasonRows,
  getDisplayStatus,
  getInitials,
  getSessionCompanySettings,
  getStatusTint,
  getTabletNoActionMessage,
  getTabletOpenDay,
  getTabletHistory,
  getTabletPunchDetail,
  getTabletPunchLayout,
  getValidTabletPosition,
  hasFailedAttempt,
  IDLE_BAND_OPEN_PREVIEW,
  IDLE_BAND_PREVIEW,
  IDLE_BAND_START,
  IDLE_BAND_SUBTITLE,
  INITIAL_TABLET_PUNCH_FLOW,
  isCameraPreviewVisible,
  isPreparingCamera,
  INITIAL_TABLET_PUNCH_MACHINE,
  isBreakStartType,
  isTabletLocationRequired,
  isLivenessDisabledMessage,
  isVerificationUnavailable,
  LIVENESS_DISABLED_MESSAGE,
  LOCATION_UNAVAILABLE_MESSAGE,
  parseDevCoordinates,
  planTabletLocation,
  MAX_FACE_ATTEMPTS,
  needsBreakTagsLoad,
  NO_ACTION_MESSAGE,
  PREPARING_CAMERA_MESSAGE,
  PREVIEW_IDLE_SECONDS,
  REASON_TIMEOUT_SECONDS,
  reduceTabletPunch,
  resolveIdleTap,
  resolveTabletAction,
  resolveTabletCoordinates,
  resolveTabletPunchedAt,
  RETURN_BAND_SUBTITLE,
  ROTATE_TABLET_MESSAGE,
  selectBreakTags,
  shouldRefreshTabletCompany,
  TABLET_COMPANY_REFRESH_MS,
  TABLET_POSITION_MAX_AGE_MS,
  TABLET_POSITION_REFRESH_MS,
  TABLET_POSITION_RETRY_MS,
  TABLET_CAPTURE_STEPS,
  TABLET_MIN_SIDE,
  UNAVAILABLE_MESSAGE,
  UNSUPPORTED_DEVICE_MESSAGE,
  type TabletAction,
  type TabletPunchFlow,
  type TabletPunchMachine,
  type TabletPunchSession,
} from "../tabletPunchRules";

const idle: TabletPunchFlow = { state: "idle", attempts: 0 };
const idleFailed: TabletPunchFlow = { state: "idle", attempts: 1 };
const recognizing: TabletPunchFlow = { state: "recognizing", attempts: 0 };
const recognizingLast: TabletPunchFlow = { state: "recognizing", attempts: 1 };
const registered: TabletPunchFlow = { state: "registered", attempts: 0 };
const blocked: TabletPunchFlow = { state: "blocked", attempts: 2 };

describe("constantes", () => {
  it("valores del flujo", () => {
    expect(MAX_FACE_ATTEMPTS).toBe(2);
    expect(AUTO_RETURN_SECONDS).toBe(30);
    expect(INITIAL_TABLET_PUNCH_FLOW).toEqual(idle);
    expect(BLOCKED_MESSAGE).toBe(
      "No pudimos validar tu identidad después de varios intentos. Por favor, comunícate con el administrador para continuar.",
    );
    expect(NO_ACTION_MESSAGE).toBe(
      "No hay acciones disponibles en este momento según tu horario.",
    );
    expect(UNAVAILABLE_MESSAGE).toBe(
      "No se pudo iniciar la verificación. Revisa la conexión e inténtalo de nuevo.",
    );
  });
});

describe("canStartRecognition / canReturnToIdle", () => {
  it("solo idle puede iniciar", () => {
    expect(canStartRecognition(idle)).toBe(true);
    expect(canStartRecognition(idleFailed)).toBe(true);
    expect(canStartRecognition(recognizing)).toBe(false);
    expect(canStartRecognition(registered)).toBe(false);
    expect(canStartRecognition(blocked)).toBe(false);
  });

  it("registered, noAction y blocked vuelven a idle", () => {
    expect(canReturnToIdle(registered)).toBe(true);
    expect(canReturnToIdle({ state: "noAction", attempts: 0 })).toBe(true);
    expect(canReturnToIdle(blocked)).toBe(true);
    expect(canReturnToIdle(idleFailed)).toBe(false);
    expect(canReturnToIdle(recognizing)).toBe(false);
    expect(canReturnToIdle({ state: "reason", attempts: 0 })).toBe(false);
  });
});

describe("textos", () => {
  it("aviso de fallo solo en idle con intentos", () => {
    expect(hasFailedAttempt(idle)).toBe(false);
    expect(hasFailedAttempt(idleFailed)).toBe(true);
    expect(hasFailedAttempt(recognizingLast)).toBe(false);
    expect(hasFailedAttempt(blocked)).toBe(false);
  });

  it("número de intento", () => {
    expect(getAttemptNumber(recognizing)).toBe(1);
    expect(getAttemptNumber(recognizingLast)).toBe(2);
    expect(getAttemptNumber(blocked)).toBe(2);
  });

  it("Intento {n} de {max}", () => {
    expect(formatAttempt(1)).toBe("Intento 1 de 2");
    expect(formatAttempt(2)).toBe("Intento 2 de 2");
  });

  it("intentos restantes", () => {
    expect(formatRemainingAttempts(1)).toBe("No te reconocimos. Te queda 1 intento.");
    expect(formatRemainingAttempts(0)).toBe("No te reconocimos. Te quedan 2 intentos.");
  });
});

describe("getTabletPunchLayout", () => {
  it("tableta en horizontal → landscape", () => {
    expect(getTabletPunchLayout(1280, 800)).toBe("landscape");
    expect(getTabletPunchLayout(1024, 600)).toBe("landscape");
  });

  it("tableta en vertical o cuadrada → rotate", () => {
    expect(getTabletPunchLayout(800, 1280)).toBe("rotate");
    expect(getTabletPunchLayout(600, 1024)).toBe("rotate");
    expect(getTabletPunchLayout(800, 800)).toBe("rotate");
  });

  it("lado menor < 600 → unsupported en vertical y en horizontal", () => {
    expect(getTabletPunchLayout(390, 844)).toBe("unsupported");
    expect(getTabletPunchLayout(844, 390)).toBe("unsupported");
    expect(getTabletPunchLayout(599, 1024)).toBe("unsupported");
    expect(getTabletPunchLayout(1024, 599)).toBe("unsupported");
  });

  it("mensajes", () => {
    expect(TABLET_MIN_SIDE).toBe(600);
    expect(UNSUPPORTED_DEVICE_MESSAGE).toBe("Este módulo solo está disponible en tableta.");
    expect(ROTATE_TABLET_MESSAGE).toBe("Gira la tableta a horizontal.");
  });
});

describe("reloj RD", () => {
  it("h:mm:ss con a. m./p. m. en hora RD", () => {
    expect(formatRDClock(new Date("2026-12-07T13:05:00Z"))).toEqual({ time: "9:05:00", period: "a. m." });
    expect(formatRDClock(new Date("2026-12-08T03:30:07Z"))).toEqual({ time: "11:30:07", period: "p. m." });
    expect(formatRDClock(new Date("2026-12-06T04:00:00Z"))).toEqual({ time: "12:00:00", period: "a. m." });
    expect(formatRDClock(new Date("2026-12-07T16:00:59Z"))).toEqual({ time: "12:00:59", period: "p. m." });
  });

  it("fecha larga y día marcado en RD", () => {
    expect(formatRDLongDate(new Date("2026-12-08T03:30:00Z"))).toBe("Lunes, 7 de diciembre de 2026");
    expect(formatRDMarkedDay(new Date("2026-12-04T13:02:00Z"))).toBe("Viernes 4 dic.");
    expect(formatRDMarkedDay(new Date("2026-12-06T04:00:00Z"))).toBe("Domingo 6 dic.");
    expect(formatRDMarkedDay(new Date("2026-09-15T13:00:00Z"))).toBe("Martes 15 sep.");
  });
});

const scenarioInput = (id: TabletMockScenarioId) => {
  const scenario = TABLET_MOCK_SCENARIOS[id];
  return buildTabletPunchInput({
    now: new Date(scenario.nowRD),
    userSchedules: MOCK_USER_SCHEDULES,
    punchesToday: scenario.punchesToday,
    permissions: [],
    companySettings: scenario.companySettings,
    userSettings: MOCK_USER_SETTINGS,
    holiday: null,
  });
};

const actionOf = (id: TabletMockScenarioId, hasBreakTags = true) =>
  resolveTabletAction({ ...scenarioInput(id), hasBreakTags });

describe("resolveTabletAction (escenarios del mock)", () => {
  it.each<[TabletMockScenarioId, string, string]>([
    ["inicio-jornada", "InicioJornada", "Inicio Jornada"],
    ["inicio-break", "InicioBreak", "Inicio Break"],
    ["fin-break", "FinBreak", "Fin Break"],
    ["inicio-almuerzo", "InicioAlmuerzo", "Entrada Almuerzo"],
    ["fin-almuerzo", "FinAlmuerzo", "Fin Almuerzo"],
    ["fin-jornada", "FinJornada", "Fin Jornada"],
    ["choque-almuerzo-break", "InicioAlmuerzo", "Entrada Almuerzo"],
    ["choque-fin-jornada-break", "FinJornada", "Fin Jornada"],
  ])("%s → %s", (id, type, label) => {
    expect(actionOf(id)).toMatchObject({ type, label });
  });

  it("sin-accion → null", () => {
    expect(actionOf("sin-accion")).toBeNull();
  });

  it("describeNoTabletAction: una línea con jornada, flags, ventanas y permisos", () => {
    const input = scenarioInput("sin-accion");
    const line = describeNoTabletAction({
      ...input,
      applyLunch: true,
      applyBreak: false,
      permissions: [
        { fromTime: "08:00:00", toTime: "10:00:00" } as (typeof input.permissions)[number],
      ],
    });
    expect(line).not.toContain("\n");
    expect(line).toContain("jornada no activa");
    expect(line).toContain("flujo: Jornada");
    expect(line).toContain("isApplyLunch: sí");
    expect(line).toContain("isApplyBreak: no");
    expect(line).toMatch(/Break ventanas \(min\): entrada\+\d+ almuerzo−\d+ tras almuerzo\+\d+ salida−\d+ enfriamiento \d+/);
    expect(line).toContain("Break en ventana: ");
    expect(line).toContain("permisos: 1 (08:00–10:00)");
  });

  it("describeNoTabletAction: jornada activa, sin horario, feriado y sin permisos", () => {
    const input = scenarioInput("inicio-break");
    const line = describeNoTabletAction({
      ...input,
      schedule: null,
      holiday: { id: 1, name: "Feriado", holidayDate: "2026-12-25", working: false },
      permissions: [],
    });
    expect(line).toContain("jornada activa");
    expect(line).toContain("horario: sin horario hoy");
    expect(line).toContain("feriado: sí");
    expect(line).toContain("permisos: 0");
    expect(line).not.toContain("Feriado");
  });

  it("los choques tienen las dos categorías visibles", () => {
    expect(getVisiblePunchCategories(scenarioInput("choque-almuerzo-break"))).toEqual([
      "Break",
      "Almuerzo",
    ]);
    expect(getVisiblePunchCategories(scenarioInput("choque-fin-jornada-break"))).toEqual([
      "Jornada",
      "Break",
    ]);
  });

  it("motivo solo en InicioBreak con motivos; Fin Break nunca", () => {
    expect(actionOf("inicio-break")?.requiresReason).toBe(true);
    expect(actionOf("inicio-break", false)?.requiresReason).toBe(false);
    expect(actionOf("fin-break")?.requiresReason).toBe(false);
    expect(actionOf("inicio-jornada")?.requiresReason).toBe(false);
  });

  it("categoría y kind", () => {
    expect(actionOf("fin-almuerzo")).toMatchObject({ category: "Almuerzo", kind: "fin" });
    expect(actionOf("inicio-break")).toMatchObject({ category: "Break", kind: "inicio" });
  });

  it("tras un FinJornada el inicio sale como Adicional", () => {
    const base = scenarioInput("fin-jornada");
    const punches = [
      ...base.punches,
      { id: 99, type: "FinJornada", status: "A Tiempo", createdDate: "2026-12-09T16:00:00-04:00" },
    ];
    const now = new Date("2026-12-09T16:30:00-04:00");
    expect(resolveTabletAction({ ...base, now, punches, hasBreakTags: true })).toMatchObject({
      type: "InicioJornadaAdicional",
      label: "Inicio Jornada Adicional",
    });
  });

  it("con un permiso Fuera de Horario vigente el inicio sale como FH", () => {
    const base = scenarioInput("inicio-jornada");
    const permissions = [
      {
        id: 31,
        schoolId: 1,
        schoolUserId: MOCK_SCHOOL_USER.id,
        permissionDate: "2026-12-09",
        fromTime: "08:00:00",
        toTime: "10:00:00",
        stateTagId: 1,
        typeTagId: 2,
        actionTagId: 3,
        stateTag: { id: 1, name: "Aprobado" },
        actionTag: { id: 3, name: "Fuera de Horario" },
      },
    ];
    expect(resolveTabletAction({ ...base, permissions, hasBreakTags: true })).toMatchObject({
      type: "InicioJornadaFH",
    });
  });

  it("feriado sin FH: sin acción con el texto del feriado", () => {
    const base = scenarioInput("inicio-jornada");
    const holiday = { id: 1, name: "Inmaculada Concepción", holidayDate: "2026-12-09", working: false };
    const input = { ...base, holiday };
    expect(resolveTabletAction({ ...input, hasBreakTags: true })).toBeNull();
    expect(getTabletNoActionMessage(input)).toBe(
      "Hoy es día no laborable (Inmaculada Concepción). No hay acciones disponibles.",
    );
    expect(getTabletNoActionMessage({ ...input, holiday: { ...holiday, name: "  " } })).toBe(
      "Hoy es día no laborable. No hay acciones disponibles.",
    );
  });

  it("sin acción por otra causa: texto actual", () => {
    expect(getTabletNoActionMessage(scenarioInput("sin-accion"))).toBe(NO_ACTION_MESSAGE);
    const base = scenarioInput("sin-accion");
    // Feriado laborable, de otro día o con la jornada activa: no es la causa.
    const holiday = { id: 1, name: "Feriado", holidayDate: "2026-12-09", working: false };
    expect(getTabletNoActionMessage({ ...base, holiday: { ...holiday, working: true } })).toBe(NO_ACTION_MESSAGE);
    expect(getTabletNoActionMessage({ ...base, holiday: { ...holiday, holidayDate: "2026-12-08" } })).toBe(
      NO_ACTION_MESSAGE,
    );
    const active = scenarioInput("inicio-break");
    expect(getTabletNoActionMessage({ ...active, holiday })).toBe(NO_ACTION_MESSAGE);
  });

  it("feriado con permiso FH utilizable: no es la causa", () => {
    const base = scenarioInput("inicio-jornada");
    const permissions = [
      {
        id: 31,
        schoolId: 1,
        schoolUserId: MOCK_SCHOOL_USER.id,
        permissionDate: "2026-12-09",
        fromTime: "08:00:00",
        toTime: "10:00:00",
        stateTagId: 1,
        typeTagId: 2,
        actionTagId: 3,
        stateTag: { id: 1, name: "Aprobado" },
        actionTag: { id: 3, name: "Fuera de Horario" },
      },
    ];
    const holiday = { id: 1, name: "Feriado", holidayDate: "2026-12-09", working: false };
    expect(getTabletNoActionMessage({ ...base, permissions, holiday })).toBe(NO_ACTION_MESSAGE);
  });

  it("sin settings del usuario no hay Almuerzo ni Break", () => {
    const input = buildTabletPunchInput({
      now: new Date(TABLET_MOCK_SCENARIOS["choque-almuerzo-break"].nowRD),
      userSchedules: MOCK_USER_SCHEDULES,
      punchesToday: TABLET_MOCK_SCENARIOS["choque-almuerzo-break"].punchesToday,
      permissions: [],
      companySettings: MOCK_COMPANY_SETTINGS,
      userSettings: null,
      holiday: null,
    });
    expect(resolveTabletAction({ ...input, hasBreakTags: true })).toBeNull();
  });
});

const IDENTITY: TabletIdentifyResponse = {
  schoolUser: MOCK_SCHOOL_USER,
  userSchedules: MOCK_USER_SCHEDULES,
  punchesToday: [],
  permissionsToday: [],
  openDayEvents: [],
};
const ACTION: TabletAction = {
  category: "Jornada",
  kind: "inicio",
  type: "InicioJornada",
  label: "Inicio Jornada",
  requiresReason: false,
};
const REASON_ACTION: TabletAction = {
  category: "Break",
  kind: "inicio",
  type: "InicioBreak",
  label: "Inicio Break",
  requiresReason: true,
};
const RESULT = { status: "A Tiempo", punchedAt: new Date("2026-12-09T12:12:37Z") };
const [TAG] = MOCK_BREAK_TAGS;

const run = (...events: Parameters<typeof reduceTabletPunch>[1][]): TabletPunchMachine =>
  events.reduce(reduceTabletPunch, INITIAL_TABLET_PUNCH_MACHINE);

describe("reduceTabletPunch", () => {
  it("idle → recognizing", () => {
    expect(run({ type: "start" }).flow).toEqual(recognizing);
  });

  it("cancelar en recognizing conserva los intentos", () => {
    expect(run({ type: "start" }, { type: "fail" }, { type: "start" }, { type: "cancel" })).toEqual({
      flow: idleFailed,
      session: null,
    });
  });

  it("dos fallos → blocked; start no sale de blocked; reset sí", () => {
    const blockedMachine = run({ type: "start" }, { type: "fail" }, { type: "start" }, { type: "fail" });
    expect(blockedMachine.flow).toEqual(blocked);
    expect(reduceTabletPunch(blockedMachine, { type: "start" })).toBe(blockedMachine);
    expect(reduceTabletPunch(blockedMachine, { type: "reset" })).toEqual(INITIAL_TABLET_PUNCH_MACHINE);
  });

  it("identificado sin motivo: sigue en recognizing hasta el POST y luego registered", () => {
    const identified = run({ type: "start" }, { type: "identified", identity: IDENTITY, action: ACTION });
    expect(identified.flow).toEqual(recognizing);
    expect(identified.session).toEqual({
      person: MOCK_SCHOOL_USER,
      userSchedules: MOCK_USER_SCHEDULES,
      punchesToday: [],
      action: ACTION,
      reason: null,
      result: null,
    });
    expect(reduceTabletPunch(identified, { type: "fail" })).toBe(identified);
    const done = reduceTabletPunch(identified, { type: "punched", result: RESULT });
    expect(done.flow).toEqual(registered);
    expect(done.session?.result).toEqual(RESULT);
  });

  it("identificado tras un fallo: conserva los intentos hasta registrar", () => {
    const machine = run(
      { type: "start" },
      { type: "fail" },
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: ACTION },
    );
    expect(machine.flow).toEqual(recognizingLast);
    expect(reduceTabletPunch(machine, { type: "punched", result: RESULT }).flow).toEqual(registered);
  });

  it("punchFailed tras identificar: intentos+1 → idle, o blocked al llegar al máximo", () => {
    const first = run(
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: ACTION },
      { type: "punchFailed" },
    );
    expect(first).toEqual({ flow: idleFailed, session: null });
    const second = [
      { type: "start" } as const,
      { type: "identified", identity: IDENTITY, action: ACTION } as const,
      { type: "punchFailed" } as const,
    ].reduce(reduceTabletPunch, first);
    expect(second).toEqual({ flow: blocked, session: null });
  });

  it("punchFailed en reason cuenta como intento fallido", () => {
    const machine = run(
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: REASON_ACTION },
      { type: "punchFailed" },
    );
    expect(machine).toEqual({ flow: idleFailed, session: null });
  });

  it("punchFailed fuera de lugar no cambia nada", () => {
    expect(run({ type: "punchFailed" })).toBe(INITIAL_TABLET_PUNCH_MACHINE);
    const recognizingOnly = run({ type: "start" });
    expect(reduceTabletPunch(recognizingOnly, { type: "punchFailed" })).toBe(recognizingOnly);
    const noAction = run({ type: "start" }, { type: "identified", identity: IDENTITY, action: null });
    expect(reduceTabletPunch(noAction, { type: "punchFailed" })).toBe(noAction);
    const done = run(
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: ACTION },
      { type: "punched", result: RESULT },
    );
    expect(reduceTabletPunch(done, { type: "punchFailed" })).toBe(done);
  });

  it("sin acción con texto: va a flow.message; con acción se ignora; reset lo limpia", () => {
    const msg = "Hoy es día no laborable (Navidad). No hay acciones disponibles.";
    const noAction = run({ type: "start" }, { type: "identified", identity: IDENTITY, action: null, noActionMessage: msg });
    expect(noAction.flow).toEqual({ state: "noAction", attempts: 0, message: msg });
    expect(reduceTabletPunch(noAction, { type: "reset" })).toBe(INITIAL_TABLET_PUNCH_MACHINE);
    const withAction = run(
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: ACTION, noActionMessage: msg },
    );
    expect(withAction.flow.message).toBeUndefined();
  });

  it("acción con motivo → reason → registered al elegir", () => {
    const reason = run({ type: "start" }, { type: "identified", identity: IDENTITY, action: REASON_ACTION });
    expect(reason.flow).toEqual({ state: "reason", attempts: 0 });
    expect(reduceTabletPunch(reason, { type: "punched", result: RESULT })).toBe(reason);
    const done = reduceTabletPunch(reason, { type: "punched", result: RESULT, reason: TAG });
    expect(done.flow).toEqual(registered);
    expect(done.session).toMatchObject({ reason: TAG, result: RESULT });
  });

  it("cancelar en reason → idle con intentos 0", () => {
    const machine = run(
      { type: "start" },
      { type: "fail" },
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: REASON_ACTION },
      { type: "cancel" },
    );
    expect(machine).toEqual(INITIAL_TABLET_PUNCH_MACHINE);
  });

  it("sin acción → noAction sin gastar intento; reset vuelve a idle", () => {
    const machine = run({ type: "start" }, { type: "identified", identity: IDENTITY, action: null });
    expect(machine.flow).toEqual({ state: "noAction", attempts: 0 });
    expect(machine.session?.action).toBeNull();
    expect(reduceTabletPunch(machine, { type: "punched", result: RESULT })).toBe(machine);
    expect(reduceTabletPunch(machine, { type: "reset" })).toEqual(INITIAL_TABLET_PUNCH_MACHINE);
  });

  it("registered → idle con reset; un segundo punched no cambia nada", () => {
    const done = run(
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: ACTION },
      { type: "punched", result: RESULT },
    );
    expect(reduceTabletPunch(done, { type: "punched", result: RESULT })).toBe(done);
    expect(reduceTabletPunch(done, { type: "reset" })).toEqual(INITIAL_TABLET_PUNCH_MACHINE);
  });

  it("eventos fuera de lugar no cambian el estado", () => {
    expect(run({ type: "fail" })).toBe(INITIAL_TABLET_PUNCH_MACHINE);
    expect(run({ type: "cancel" })).toBe(INITIAL_TABLET_PUNCH_MACHINE);
    expect(run({ type: "reset" })).toBe(INITIAL_TABLET_PUNCH_MACHINE);
    expect(run({ type: "identified", identity: IDENTITY, action: ACTION })).toBe(
      INITIAL_TABLET_PUNCH_MACHINE,
    );
    expect(run({ type: "punched", result: RESULT })).toBe(INITIAL_TABLET_PUNCH_MACHINE);
    expect(run({ type: "unavailable" })).toBe(INITIAL_TABLET_PUNCH_MACHINE);
  });
});

describe("verificación no disponible (no gasta intento)", () => {
  const idleUnavailable: TabletPunchFlow = { state: "idle", attempts: 0, unavailable: true };

  it("recognizing → idle con aviso y sin sumar intento", () => {
    const machine = run({ type: "start" }, { type: "unavailable" });
    expect(machine).toEqual({ flow: idleUnavailable, session: null });
    expect(isVerificationUnavailable(machine.flow)).toBe(true);
    expect(hasFailedAttempt(machine.flow)).toBe(false);
  });

  it("conserva los intentos previos y nunca bloquea", () => {
    const machine = run(
      { type: "start" },
      { type: "fail" },
      { type: "start" },
      { type: "unavailable" },
      { type: "start" },
      { type: "unavailable" },
      { type: "start" },
      { type: "unavailable" },
    );
    expect(machine.flow).toEqual({ state: "idle", attempts: 1, unavailable: true });
    expect(canStartRecognition(machine.flow)).toBe(true);
  });

  it("el aviso se limpia al volver a empezar, cancelar o fallar", () => {
    const unavailable = run({ type: "start" }, { type: "unavailable" });
    const restarted = reduceTabletPunch(unavailable, { type: "start" });
    expect(restarted.flow).toEqual(recognizing);
    expect(isVerificationUnavailable(restarted.flow)).toBe(false);
    expect(reduceTabletPunch(restarted, { type: "cancel" }).flow).toEqual(idle);
    expect(reduceTabletPunch(restarted, { type: "fail" }).flow).toEqual(idleFailed);
  });

  it("solo aplica en recognizing sin identidad", () => {
    const identified = run({ type: "start" }, { type: "identified", identity: IDENTITY, action: ACTION });
    expect(reduceTabletPunch(identified, { type: "unavailable" })).toBe(identified);
    const blockedMachine = run({ type: "start" }, { type: "fail" }, { type: "start" }, { type: "fail" });
    expect(reduceTabletPunch(blockedMachine, { type: "unavailable" })).toBe(blockedMachine);
  });

  it("isVerificationUnavailable solo en idle", () => {
    expect(isVerificationUnavailable(idleUnavailable)).toBe(true);
    expect(isVerificationUnavailable(idle)).toBe(false);
    expect(isVerificationUnavailable({ state: "recognizing", attempts: 0, unavailable: true })).toBe(
      false,
    );
  });
});

describe("punchMessage / punchUnavailable (no gastan intento)", () => {
  const identifiedAfterFail = () =>
    run(
      { type: "start" },
      { type: "fail" },
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: ACTION },
    );

  it("punchMessage tras identificar → idle con el mensaje y los mismos intentos", () => {
    const machine = reduceTabletPunch(identifiedAfterFail(), {
      type: "punchMessage",
      message: "La tableta está fuera del área permitida. Comunícate con el administrador.",
    });
    expect(machine).toEqual({
      flow: { state: "idle", attempts: 1, message: "La tableta está fuera del área permitida. Comunícate con el administrador." },
      session: null,
    });
    expect(isVerificationUnavailable(machine.flow)).toBe(false);
  });

  it("punchUnavailable tras identificar → idle no disponible con el mensaje", () => {
    const machine = reduceTabletPunch(identifiedAfterFail(), {
      type: "punchUnavailable",
      message: LOCATION_UNAVAILABLE_MESSAGE,
    });
    expect(machine).toEqual({
      flow: { state: "idle", attempts: 1, unavailable: true, message: LOCATION_UNAVAILABLE_MESSAGE },
      session: null,
    });
    expect(isVerificationUnavailable(machine.flow)).toBe(true);
  });

  it("válidos en reason (Inicio Break) y nunca bloquean", () => {
    const reason = run(
      { type: "start" },
      { type: "fail" },
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: REASON_ACTION },
    );
    const machine = reduceTabletPunch(reason, { type: "punchMessage", message: "x" });
    expect(machine.flow).toEqual({ state: "idle", attempts: 1, message: "x" });
    expect(canStartRecognition(machine.flow)).toBe(true);
  });

  it("notice durante la verificación → idle con el mensaje, sin gastar intento", () => {
    const machine = run({ type: "start" }, { type: "fail" }, { type: "start" }, { type: "notice", message: "x" });
    expect(machine).toEqual({ flow: { state: "idle", attempts: 1, message: "x" }, session: null });
  });

  it("notice fuera de lugar no cambia nada", () => {
    const event = { type: "notice" as const, message: "x" };
    expect(run(event)).toBe(INITIAL_TABLET_PUNCH_MACHINE);
    const identified = run({ type: "start" }, { type: "identified", identity: IDENTITY, action: ACTION });
    expect(reduceTabletPunch(identified, event)).toBe(identified);
  });

  it("el mensaje se limpia al volver a empezar", () => {
    const machine = reduceTabletPunch(identifiedAfterFail(), { type: "punchMessage", message: "x" });
    expect(reduceTabletPunch(machine, { type: "start" }).flow).toEqual(recognizingLast);
  });

  it.each(["punchMessage", "punchUnavailable"] as const)("%s fuera de lugar no cambia nada", (type) => {
    const event = { type, message: "x" };
    expect(run(event)).toBe(INITIAL_TABLET_PUNCH_MACHINE);
    const recognizingOnly = run({ type: "start" });
    expect(reduceTabletPunch(recognizingOnly, event)).toBe(recognizingOnly);
    const noAction = run({ type: "start" }, { type: "identified", identity: IDENTITY, action: null });
    expect(reduceTabletPunch(noAction, event)).toBe(noAction);
    const done = run(
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: ACTION },
      { type: "punched", result: RESULT },
    );
    expect(reduceTabletPunch(done, event)).toBe(done);
  });

  it("isBreakStartType solo para InicioBreak", () => {
    expect(isBreakStartType("InicioBreak")).toBe(true);
    expect(isBreakStartType("FinBreak")).toBe(false);
    expect(isBreakStartType("InicioJornada")).toBe(false);
  });

  it("textos y límite del motivo", () => {
    expect(LOCATION_UNAVAILABLE_MESSAGE).toBe(
      "No se pudo obtener la ubicación de la tableta. Inténtalo de nuevo.",
    );
    expect(REASON_TIMEOUT_SECONDS).toBe(60);
  });
});

describe("attemptsExpired (reinicio de intentos por inactividad)", () => {
  it("la constante es 60 s", () => {
    expect(ATTEMPTS_RESET_SECONDS).toBe(60);
  });

  it("idle con intentos > 0 → intentos 0 y sin aviso", () => {
    const failed = run({ type: "start" }, { type: "fail" });
    expect(hasFailedAttempt(failed.flow)).toBe(true);
    const machine = reduceTabletPunch(failed, { type: "attemptsExpired" });
    expect(machine).toEqual(INITIAL_TABLET_PUNCH_MACHINE);
    expect(hasFailedAttempt(machine.flow)).toBe(false);
  });

  it("también limpia el mensaje o el aviso de no disponible que acompañe a los intentos", () => {
    const unavailable = run({ type: "start" }, { type: "fail" }, { type: "start" }, { type: "unavailable" });
    expect(reduceTabletPunch(unavailable, { type: "attemptsExpired" })).toEqual(
      INITIAL_TABLET_PUNCH_MACHINE,
    );
  });

  it("idle sin intentos, recognizing, reason, blocked y registered no cambian", () => {
    const idleUnavailable = run({ type: "start" }, { type: "unavailable" });
    const recognizingFailed = run({ type: "start" }, { type: "fail" }, { type: "start" });
    const reason = run(
      { type: "start" },
      { type: "fail" },
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: REASON_ACTION },
    );
    const blockedMachine = run({ type: "start" }, { type: "fail" }, { type: "start" }, { type: "fail" });
    const done = run(
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: ACTION },
      { type: "punched", result: RESULT },
    );
    for (const machine of [
      INITIAL_TABLET_PUNCH_MACHINE,
      idleUnavailable,
      recognizingFailed,
      reason,
      blockedMachine,
      done,
    ]) {
      expect(reduceTabletPunch(machine, { type: "attemptsExpired" })).toBe(machine);
    }
  });
});

describe("parseDevCoordinates", () => {
  it.each([
    ["18.4861,-69.9312", { latitude: 18.4861, longitude: -69.9312 }],
    [" 18.4861 , -69.9312 ", { latitude: 18.4861, longitude: -69.9312 }],
    ["-90,180", { latitude: -90, longitude: 180 }],
    ["0,0", { latitude: 0, longitude: 0 }],
  ])("%p → coordenadas", (raw, expected) => {
    expect(parseDevCoordinates(raw)).toEqual(expected);
  });

  it.each([
    undefined,
    "",
    "18.4861",
    "18.4861,",
    ",-69.9312",
    "18.4861,-69.9312,5",
    "abc,-69.9312",
    "18.4861;-69.9312",
    "90.1,0",
    "0,-180.5",
    "Infinity,0",
    "NaN,0",
  ])("%p → null", (raw) => {
    expect(parseDevCoordinates(raw)).toBeNull();
  });
});

describe("classifyLivenessError", () => {
  it("la X del detector cancela sin gastar intento", () => {
    expect(classifyLivenessError("UserCancelledException")).toBe("cancel");
  });

  it("solo el tiempo agotado del reto gasta intento", () => {
    expect(classifyLivenessError("FaceInOvalMatchExceededTimeLimitException")).toBe("fail");
    expect(classifyLivenessError("SessionTimedOutException")).toBe("fail");
  });

  it.each([
    "AccessDeniedException",
    "SessionNotFoundException",
    "CameraPermissionDeniedException",
    "VideoEncodingException",
    "VideoMuxingException",
    "UnsupportedChallengeTypeException",
    "FaceLivenessDetectionException",
    "ServiceException",
    "ValidationException",
    "LIVENESS_ERROR",
  ])("%s → unavailable", (code) => {
    expect(classifyLivenessError(code)).toBe("unavailable");
  });

  it("código ausente, vacío o numérico → unavailable", () => {
    expect(classifyLivenessError(undefined)).toBe("unavailable");
    expect(classifyLivenessError("")).toBe("unavailable");
    expect(classifyLivenessError(500)).toBe("unavailable");
  });

  it("rotación de pantalla no soportada → rotation, aviso sin gastar intento", () => {
    expect(ROTATION_NOT_SUPPORTED_CODE).toBe("DeviceRotationNotSupported");
    expect(classifyLivenessError("DeviceRotationNotSupported")).toBe("rotation");
    expect(ROTATION_NOT_SUPPORTED_MESSAGE).toBe(
      "No se pudo iniciar la verificación. Comunícate con el administrador.",
    );
    const machine = reduceTabletPunch(
      { flow: { state: "recognizing", attempts: 1 }, session: null },
      { type: "notice", message: ROTATION_NOT_SUPPORTED_MESSAGE },
    );
    expect(machine).toEqual({
      flow: { state: "idle", attempts: 1, message: ROTATION_NOT_SUPPORTED_MESSAGE },
      session: null,
    });
  });
});

const session = (over: Partial<TabletPunchSession> = {}): TabletPunchSession => ({
  person: MOCK_SCHOOL_USER,
  userSchedules: MOCK_USER_SCHEDULES,
  punchesToday: [],
  action: null,
  reason: null,
  result: null,
  ...over,
});

describe("helpers de la vista", () => {
  it("iniciales y ID · rol", () => {
    expect(getInitials("María Fernández")).toBe("MF");
    expect(getInitials("  ana  maría  lópez ")).toBe("AM");
    expect(formatPersonMeta(MOCK_SCHOOL_USER)).toBe("ID 1042 · Supervisora de Tienda");
  });

  it("estado mostrado y su tinte", () => {
    expect(getDisplayStatus({ status: "" })).toBe("A Tiempo");
    expect(getDisplayStatus({ status: "Tardanza" })).toBe("Tardanza");
    expect(getStatusTint("Tardanza")).toBe(DANGER_TINT_BACKGROUND);
    expect(getStatusTint("Error de Imagen")).toBe(DANGER_TINT_BACKGROUND);
    expect(getStatusTint("Fuera de Horario")).toBe(WARNING_TINT_BACKGROUND);
    expect(getStatusTint("A Tiempo")).toBe(SUCCESS_TINT_BACKGROUND);
  });

  it("detalle: Tardanza con duración, Motivo en Inicio Break, nada en el resto", () => {
    const at = (iso: string) => ({ status: "Tardanza", punchedAt: new Date(iso) });
    expect(
      getTabletPunchDetail(session({ action: ACTION, result: at("2026-12-09T08:12:37-04:00") })),
    ).toEqual({ label: "Tardanza", value: "12 min" });
    expect(
      getTabletPunchDetail(
        session({
          action: ACTION,
          result: { status: "A Tiempo", punchedAt: new Date("2026-12-09T07:58:00-04:00") },
        }),
      ),
    ).toBeNull();
    expect(
      getTabletPunchDetail(
        session({
          action: REASON_ACTION,
          reason: TAG,
          result: { status: "A Tiempo", punchedAt: new Date("2026-12-09T10:30:15-04:00") },
        }),
      ),
    ).toEqual({ label: "Motivo", value: TAG.name });
    expect(getTabletPunchDetail(session({ action: ACTION }))).toBeNull();
  });

  it("historial: más reciente arriba, el ponche nuevo marcado", () => {
    const rows = getTabletHistory(
      session({
        punchesToday: TABLET_MOCK_SCENARIOS["inicio-break"].punchesToday,
        action: REASON_ACTION,
        reason: TAG,
        result: { status: "A Tiempo", punchedAt: new Date("2026-12-09T10:30:15-04:00") },
      }),
    );
    expect(rows).toEqual([
      { key: "new", label: "Inicio Break", time: "10:30:15 a. m.", status: "A Tiempo", isNew: true },
      { key: "1", label: "Inicio Jornada", time: "8:12:37 a. m.", status: "Tardanza", isNew: false },
    ]);
  });

  it("historial sin ponche nuevo: solo los del día", () => {
    const rows = getTabletHistory(
      session({ punchesToday: TABLET_MOCK_SCENARIOS["fin-almuerzo"].punchesToday }),
    );
    expect(rows.map((r) => r.label)).toEqual([
      "Entrada Almuerzo",
      "Fin Break",
      "Inicio Break",
      "Inicio Jornada",
    ]);
    expect(rows.some((r) => r.isNew)).toBe(false);
    expect(getTabletHistory(session())).toEqual([]);
  });
});

describe("vista previa de cámara en idle", () => {
  it("constantes y textos de la banda", () => {
    expect(PREVIEW_IDLE_SECONDS).toBe(30);
    expect(IDLE_BAND_START).toBe("Toca la imagen para Registrar Acceso");
    expect(IDLE_BAND_OPEN_PREVIEW).toBe("Toca la imagen para encender la cámara");
    expect(IDLE_BAND_PREVIEW).toBe("Toca de nuevo para Registrar Acceso");
    expect(IDLE_BAND_SUBTITLE).toBe("Mira de frente a la cámara");
  });

  it("acceso: error de vista previa o sin permiso → unavailable", () => {
    const granted = { granted: true, canAskAgain: true };
    expect(getCameraAccess({ previewFailed: true, permission: granted })).toBe("unavailable");
    expect(getCameraAccess({ previewFailed: false, permission: null })).toBe("unavailable");
    expect(
      getCameraAccess({
        previewFailed: false,
        permission: { granted: false, canAskAgain: false },
      }),
    ).toBe("unavailable");
  });

  it("acceso: con permiso → granted; pendiente → askable", () => {
    expect(
      getCameraAccess({
        previewFailed: false,
        permission: { granted: true, canAskAgain: false },
      }),
    ).toBe("granted");
    expect(
      getCameraAccess({
        previewFailed: false,
        permission: { granted: false, canAskAgain: true },
      }),
    ).toBe("askable");
  });

  it("1.er toque en reposo enciende la vista previa (o pide permiso); 2.º toque inicia", () => {
    expect(resolveIdleTap("rest", "granted")).toBe("openPreview");
    expect(resolveIdleTap("rest", "askable")).toBe("requestPermission");
    expect(resolveIdleTap("preview", "granted")).toBe("startRecognition");
  });

  it("sin vista previa disponible, 1 toque inicia como hoy", () => {
    expect(resolveIdleTap("rest", "unavailable")).toBe("startRecognition");
    expect(resolveIdleTap("preview", "unavailable")).toBe("startRecognition");
  });

  it("banda según subestado", () => {
    expect(getIdleBand("rest", "unavailable")).toEqual({
      title: IDLE_BAND_START,
      subtitle: IDLE_BAND_SUBTITLE,
      a11yLabel: "Registrar Acceso",
    });
    expect(getIdleBand("rest", "granted")).toEqual({
      title: IDLE_BAND_OPEN_PREVIEW,
      subtitle: IDLE_BAND_SUBTITLE,
      a11yLabel: "Encender la cámara",
    });
    expect(getIdleBand("rest", "askable").title).toBe(IDLE_BAND_OPEN_PREVIEW);
    expect(getIdleBand("preview", "granted")).toEqual({
      title: IDLE_BAND_PREVIEW,
      subtitle: null,
      a11yLabel: "Registrar Acceso",
    });
  });

  it("la vista previa solo se ve en idle, en preview y con permiso", () => {
    expect(isCameraPreviewVisible(idle, "preview", "granted")).toBe(true);
    expect(isCameraPreviewVisible(idleFailed, "preview", "granted")).toBe(true);
    expect(isCameraPreviewVisible(idle, "rest", "granted")).toBe(false);
    expect(isCameraPreviewVisible(idle, "preview", "askable")).toBe(false);
    expect(isCameraPreviewVisible(idle, "preview", "unavailable")).toBe(false);
    expect(isCameraPreviewVisible(recognizing, "preview", "granted")).toBe(false);
    expect(isCameraPreviewVisible(registered, "preview", "granted")).toBe(false);
    expect(isCameraPreviewVisible(blocked, "preview", "granted")).toBe(false);
  });

  it("entrega de la cámara: espera según si la vista previa llegó a abrir", () => {
    expect(getPreviewReleaseMs(true)).toBe(CAMERA_RELEASE_MS);
    expect(getPreviewReleaseMs(false)).toBe(CAMERA_RELEASE_NOT_READY_MS);
    expect(CAMERA_RELEASE_NOT_READY_MS).toBeGreaterThan(CAMERA_RELEASE_MS);
  });

  it("espera restante hasta que la cámara quede libre", () => {
    expect(getCameraWaitMs(1_000, 0)).toBe(0);
    expect(getCameraWaitMs(1_000, 1_000)).toBe(0);
    expect(getCameraWaitMs(1_000, 1_400)).toBe(400);
    expect(getCameraWaitMs(2_000, 1_400)).toBe(0);
  });
});

describe("filas de la tarjeta Verificando…", () => {
  const statuses = (phase: Parameters<typeof getCaptureSteps>[0]) =>
    getCaptureSteps(phase).map((step) => `${step.label}: ${step.status}`);

  it("orden y textos de las filas", () => {
    expect(TABLET_CAPTURE_STEPS.map((step) => step.label)).toEqual([
      "Rostro detectado",
      "Prueba de luz",
      "Identificación",
      "Acción según tu horario",
    ]);
  });

  it("fase según el avance de la captura", () => {
    expect(getCapturePhase({ analysisComplete: false, identified: false })).toBe("light");
    expect(getCapturePhase({ analysisComplete: true, identified: false })).toBe("identify");
    expect(getCapturePhase({ analysisComplete: true, identified: true })).toBe("action");
    expect(getCapturePhase({ analysisComplete: false, identified: true })).toBe("action");
  });

  it("detector montado: luz en curso, identificación y acción pendientes", () => {
    expect(statuses("light")).toEqual([
      "Rostro detectado: done",
      "Prueba de luz: active",
      "Identificación: pending",
      "Acción según tu horario: pending",
    ]);
  });

  it("tras onAnalysisComplete: luz hecha, identificación en curso", () => {
    expect(statuses("identify")).toEqual([
      "Rostro detectado: done",
      "Prueba de luz: done",
      "Identificación: active",
      "Acción según tu horario: pending",
    ]);
  });

  it("identificado: acción según horario en curso", () => {
    expect(statuses("action")).toEqual([
      "Rostro detectado: done",
      "Prueba de luz: done",
      "Identificación: done",
      "Acción según tu horario: active",
    ]);
  });

  it("siempre hay exactamente una fila activa", () => {
    for (const phase of ["light", "identify", "action"] as const) {
      expect(getCaptureSteps(phase).filter((step) => step.status === "active")).toHaveLength(1);
    }
  });
});

describe("paso de vista previa a detector", () => {
  it("constantes", () => {
    expect(PREPARING_CAMERA_MESSAGE).toBe("Preparando cámara…");
    expect(FRAME_FADE_MS).toBe(300);
    expect(FRAME_CAPTURE_TIMEOUT_MS).toBe(1500);
  });

  it("la vista previa sigue viva en recognizing solo mientras se crea la sesión", () => {
    expect(isCameraPreviewVisible(recognizing, "preview", "granted", "session")).toBe(true);
    expect(isCameraPreviewVisible(recognizing, "preview", "granted", "frozen")).toBe(false);
    expect(isCameraPreviewVisible(recognizing, "preview", "granted", "detector")).toBe(false);
    expect(isCameraPreviewVisible(recognizing, "preview", "granted", null)).toBe(false);
    expect(isCameraPreviewVisible(recognizing, "rest", "granted", "session")).toBe(false);
    expect(isCameraPreviewVisible(recognizing, "preview", "unavailable", "session")).toBe(false);
  });

  it("si la sesión falla (vuelve a idle) la vista previa sigue viva", () => {
    const failed = run({ type: "start" }, { type: "unavailable" });
    expect(isCameraPreviewVisible(failed.flow, "preview", "granted", null)).toBe(true);
    expect(failed.flow.attempts).toBe(0);
  });

  it("etapa visible según el detector", () => {
    expect(getHandoffStage(null, false)).toBeNull();
    expect(getHandoffStage(null, true)).toBeNull();
    expect(getHandoffStage("session", false)).toBe("session");
    expect(getHandoffStage("frozen", false)).toBe("frozen");
    expect(getHandoffStage("frozen", true)).toBe("detector");
  });

  it("banda Preparando cámara… hasta montar el detector", () => {
    expect(isPreparingCamera("session")).toBe(true);
    expect(isPreparingCamera("frozen")).toBe(true);
    expect(isPreparingCamera("detector")).toBe(false);
    expect(isPreparingCamera(null)).toBe(false);
  });
});

const OPEN_START = {
  id: 3,
  type: "InicioJornada",
  status: "A Tiempo",
  createdDate: "2026-12-10T08:00:00-04:00",
};

const openIdentity = (
  openDayEvents: TabletIdentifyResponse["openDayEvents"],
  punchOpen = true,
): TabletIdentifyResponse => ({
  ...IDENTITY,
  schoolUser: { ...MOCK_SCHOOL_USER, punchOpen, dateOpen: "2026-12-10 08:00:00" },
  openDayEvents,
});

describe("getTabletOpenDay / formatOpenDayMessage", () => {
  it("InicioJornada abierto de otro día → su fecha", () => {
    expect(getTabletOpenDay(openIdentity([OPEN_START]))).toEqual(new Date(OPEN_START.createdDate));
  });

  it("sin punchOpen, sin eventos o con FinJornada posterior → null", () => {
    expect(getTabletOpenDay(IDENTITY)).toBeNull();
    expect(getTabletOpenDay(openIdentity([OPEN_START], false))).toBeNull();
    expect(getTabletOpenDay(openIdentity([]))).toBeNull();
    const fin = { ...OPEN_START, id: 4, type: "FinJornada", createdDate: "2026-12-10T17:00:00-04:00" };
    expect(getTabletOpenDay(openIdentity([OPEN_START, fin]))).toBeNull();
  });

  it("InicioJornada rechazado no cuenta", () => {
    expect(getTabletOpenDay(openIdentity([{ ...OPEN_START, status: "Fuera de área" }]))).toBeNull();
  });

  it("mensaje con DD/MM en RD", () => {
    expect(formatOpenDayMessage(new Date("2026-12-10T08:00:00-04:00"))).toBe(
      "Tienes la jornada del 10/12 sin cerrar. Ciérrala desde tu teléfono o comunícate con el administrador.",
    );
    expect(formatOpenDayMessage(new Date("2026-12-11T02:00:00Z"))).toContain("del 10/12 ");
  });
});

describe("contexto de compañía de la tableta", () => {
  const at = Date.parse("2026-12-10T10:00:00-04:00");

  it("refresco: sin carga, a los 30 min o al cambiar de día RD", () => {
    expect(shouldRefreshTabletCompany(null, at)).toBe(true);
    expect(shouldRefreshTabletCompany(at, at + TABLET_COMPANY_REFRESH_MS - 1)).toBe(false);
    expect(shouldRefreshTabletCompany(at, at + TABLET_COMPANY_REFRESH_MS)).toBe(true);
    const late = Date.parse("2026-12-10T23:50:00-04:00");
    expect(shouldRefreshTabletCompany(late, late + 15 * 60_000)).toBe(true);
  });

  it("ajustes de la sesión: schoolUsers[0].school, luego user.school, si no null", () => {
    const settings = { isApplyBreak: true };
    expect(
      getSessionCompanySettings({ user: { schoolUsers: [{ school: { settings } }] } } as never),
    ).toBe(settings);
    expect(getSessionCompanySettings({ school: { settings } } as never)).toBe(settings);
    expect(getSessionCompanySettings(null)).toBeNull();
  });

  const BREAK_SETTINGS = { categoryDefaultIds: { catBreakTypeId: { value: 90 } } };

  it("motivos: categoría catBreakTypeId; sin respuesta se conservan, aunque nunca cargaran", () => {
    const tags = [
      { id: 2, name: "Merienda", category: { id: 90 } },
      { id: 1, name: "Baño", category: { id: 90 } },
      { id: 3, name: "Otro", category: { id: 7 } },
    ];
    expect(selectBreakTags(tags, BREAK_SETTINGS, null)?.map((t) => t.id)).toEqual([1, 2]);
    expect(selectBreakTags(tags, {}, MOCK_BREAK_TAGS)).toEqual([]);
    expect(selectBreakTags([], BREAK_SETTINGS, MOCK_BREAK_TAGS)).toBe(MOCK_BREAK_TAGS);
    expect(selectBreakTags([], BREAK_SETTINGS, null)).toBeNull();
  });

  it("carga al deducir: solo InicioBreak, motivos nunca cargados y catBreakTypeId configurado", () => {
    expect(needsBreakTagsLoad(REASON_ACTION, null, BREAK_SETTINGS)).toBe(true);
    expect(needsBreakTagsLoad(REASON_ACTION, [], BREAK_SETTINGS)).toBe(false);
    expect(needsBreakTagsLoad(REASON_ACTION, MOCK_BREAK_TAGS, BREAK_SETTINGS)).toBe(false);
    expect(needsBreakTagsLoad(REASON_ACTION, null, {})).toBe(false);
    expect(needsBreakTagsLoad(REASON_ACTION, null, null)).toBe(false);
    expect(needsBreakTagsLoad(ACTION, null, BREAK_SETTINGS)).toBe(false);
    expect(needsBreakTagsLoad({ ...REASON_ACTION, type: "FinBreak", kind: "fin" }, null, BREAK_SETTINGS)).toBe(
      false,
    );
  });

  it("texto de motivos no disponibles", () => {
    expect(BREAK_TAGS_UNAVAILABLE_MESSAGE).toBe(
      "No se pudieron cargar los motivos del Break. Inténtalo de nuevo.",
    );
  });
});

describe("ubicación de la tableta", () => {
  const coords = { latitude: 18.47, longitude: -69.9 };
  const dev = { latitude: 1, longitude: 2 };
  const now = 1_000_000_000;

  it("guardada vigente hasta 30 min", () => {
    expect(getValidTabletPosition(null, now)).toBeNull();
    expect(getValidTabletPosition({ coords, at: now - TABLET_POSITION_MAX_AGE_MS + 1 }, now)).toBe(coords);
    expect(getValidTabletPosition({ coords, at: now - TABLET_POSITION_MAX_AGE_MS }, now)).toBeNull();
  });

  it("plan al ponchar: guardada > lectura en curso > sin reintento tras fallo > leer", () => {
    const base = { hasValidSaved: false, inFlight: false, lastFailureAt: null, nowMs: now };
    expect(planTabletLocation({ ...base, hasValidSaved: true, inFlight: true })).toBe("saved");
    expect(planTabletLocation({ ...base, inFlight: true, lastFailureAt: now - 1000 })).toBe("join");
    expect(planTabletLocation(base)).toBe("read");
    expect(planTabletLocation({ ...base, lastFailureAt: now - 1000 })).toBe("fallback");
    // Reintento del ponche: solo con MÁS de 60 s desde el último fallo.
    expect(planTabletLocation({ ...base, lastFailureAt: now - TABLET_POSITION_RETRY_MS })).toBe(
      "fallback",
    );
    expect(planTabletLocation({ ...base, lastFailureAt: now - TABLET_POSITION_RETRY_MS - 1 })).toBe(
      "read",
    );
    expect(planTabletLocation({ ...base, lastFailureAt: now - 10 * 60_000 })).toBe("read");
    // Con una lectura en curso se espera esa aunque el fallo sea viejo.
    expect(planTabletLocation({ ...base, inFlight: true, lastFailureAt: now - 5 * 60_000 })).toBe(
      "join",
    );
  });

  it("reintento del ponche: 60 s, distinto del refresco en segundo plano (10 min)", () => {
    expect(TABLET_POSITION_RETRY_MS).toBe(60_000);
    expect(TABLET_POSITION_REFRESH_MS).toBe(10 * 60_000);
  });

  it("lectura nueva primero; DEV solo sin ninguna guardada", () => {
    expect(resolveTabletCoordinates(coords, null, dev)).toBe(coords);
    expect(resolveTabletCoordinates(null, null, dev)).toBe(dev);
    expect(resolveTabletCoordinates(null, { coords, at: 0 }, dev)).toBeNull();
    expect(resolveTabletCoordinates(null, null, null)).toBeNull();
  });

  it("isValidLocation: usuario ?? compañía", () => {
    expect(isTabletLocationRequired({ isValidLocation: false }, { isValidLocation: true })).toBe(false);
    expect(isTabletLocationRequired({}, { isValidLocation: true })).toBe(true);
    expect(isTabletLocationRequired(undefined, null)).toBe(false);
  });
});

describe("hora del ponche registrado", () => {
  const sentAt = new Date("2026-12-14T15:00:53.000Z"); // 11:00:53 RD

  it("usa la createdDate del evento (hora RD del servidor), no la de la identificación", () => {
    const at = resolveTabletPunchedAt({ createdDate: "2026-12-14 11:01:24" }, sentAt);
    expect(at.toISOString()).toBe("2026-12-14T15:01:24.000Z");
    expect(formatRDClock(at).time).toBe("11:01:24");
  });

  it("ISO con zona → tal cual", () => {
    expect(resolveTabletPunchedAt({ createdDate: "2026-12-14T15:01:24.000Z" }, sentAt).toISOString()).toBe(
      "2026-12-14T15:01:24.000Z",
    );
  });

  it.each([
    ["sin createdDate", {}],
    ["vacía", { createdDate: "  " }],
    ["solo fecha", { createdDate: "2026-12-14" }],
    ["no es texto", { createdDate: 123 }],
    ["inválida", { createdDate: "ayer" }],
    ["evento null", null],
  ])("%s → hora local del envío", (_label, event) => {
    expect(resolveTabletPunchedAt(event, sentAt)).toBe(sentAt);
  });

  it("el historial y el detalle muestran la hora del servidor", () => {
    const machine = reduceTabletPunch(
      { flow: { state: "recognizing", attempts: 0 }, session: null },
      {
        type: "identified",
        identity: {
          schoolUser: MOCK_SCHOOL_USER,
          userSchedules: [],
          punchesToday: [],
          permissionsToday: [],
          openDayEvents: [],
        } as unknown as TabletIdentifyResponse,
        action: { category: "Break", kind: "fin", type: "FinBreak", label: "Fin Break", requiresReason: false },
      },
    );
    const punchedAt = resolveTabletPunchedAt({ createdDate: "2026-12-14 11:01:24" }, sentAt);
    const done = reduceTabletPunch(machine, { type: "punched", result: { status: "A Tiempo", punchedAt } });
    expect(done.session?.result?.punchedAt).toBe(punchedAt);
    expect(getTabletHistory(done.session!)[0]).toMatchObject({ isNew: true, time: "11:01:24 a. m." });
  });
});

describe("volver al inicio: solo el panel izquierdo", () => {
  it("idle arranca; registrado/sin acción/bloqueado vuelven; lo demás nada", () => {
    expect(getCameraPaneTap(idle)).toBe("start");
    expect(getCameraPaneTap(idleFailed)).toBe("start");
    expect(getCameraPaneTap(registered)).toBe("return");
    expect(getCameraPaneTap({ state: "noAction", attempts: 0 })).toBe("return");
    expect(getCameraPaneTap(blocked)).toBe("return");
    expect(getCameraPaneTap(recognizing)).toBeNull();
    expect(getCameraPaneTap({ state: "reason", attempts: 0 })).toBeNull();
  });

  it("la banda dice dónde tocar", () => {
    expect(RETURN_BAND_SUBTITLE).toBe("Toca la imagen para volver al inicio");
  });
});

describe("selector de motivos", () => {
  it.each([
    [0, []],
    [1, [[1]]],
    [4, [[1, 2], [3, 4]]],
    [5, [[1, 2], [3, 4], [5]]],
  ])("%i motivos → filas de dos", (n, rows) => {
    expect(getReasonRows(Array.from({ length: n }, (_, i) => i + 1))).toEqual(rows);
  });
});

describe("prueba de vida deshabilitada", () => {
  it.each([
    "La prueba de vida no está habilitada para esta compañía",
    "La prueba de vida no está habilitada para esta compañía.",
    "  la PRUEBA de vida no esta  habilitada para esta compania ",
  ])("%s → deshabilitada", (message) => {
    expect(isLivenessDisabledMessage(message)).toBe(true);
  });

  it.each([null, undefined, 42, "", "No se pudo iniciar la verificación facial.", "Network Error"])(
    "%s → no",
    (message) => {
      expect(isLivenessDisabledMessage(message)).toBe(false);
    },
  );

  it("aviso sin gastar intento (notice → idle con el mensaje)", () => {
    const next = reduceTabletPunch(
      { flow: { state: "recognizing", attempts: 1 }, session: null },
      { type: "notice", message: LIVENESS_DISABLED_MESSAGE },
    );
    expect(next.flow).toEqual({ state: "idle", attempts: 1, message: LIVENESS_DISABLED_MESSAGE });
    expect(LIVENESS_DISABLED_MESSAGE).toBe(
      "La verificación facial no está disponible en esta compañía. Comunícate con el administrador.",
    );
  });
});

describe("enfriamiento del Break (misma regla que punchinout)", () => {
  // La tableta y punchinout.tsx usan la misma isBreakVisible (punchRules), que
  // compara minutos enteros del reloj RD: con 1 min de espera, un Fin Break a
  // las 11:02:46 deja iniciar otro desde las 11:03:00.
  const cfg = {
    startAfterEntry: 0,
    endBeforeLunch: 0,
    startAfterLunch: 0,
    endBeforeExit: 0,
    cooldownAfterBreak: 1,
  };
  const punches = [
    { id: 1, type: "InicioJornada", status: "A Tiempo", createdDate: "2026-12-14 08:00:00" },
    { id: 2, type: "InicioBreak", status: "A Tiempo", createdDate: "2026-12-14 11:00:10" },
    { id: 3, type: "FinBreak", status: "A Tiempo", createdDate: "2026-12-14 11:02:46" },
  ];
  const rd = (time: string) => new Date(`2026-12-14T${time}-04:00`);

  it.each([
    ["11:02:59", false],
    ["11:03:00", true],
    ["11:03:20", true],
  ])("%s → %s", (time, visible) => {
    expect(isBreakVisible(punches, rd(time), null, cfg)).toBe(visible);
  });
});

describe("formatTabletHolidayNotice", () => {
  const NOW = new Date("2026-12-25T10:00:00-04:00");
  const HOLIDAY = { id: 1, name: "Navidad", holidayDate: "2026-12-25", working: false };

  it("feriado no laborable de hoy: con y sin motivo", () => {
    expect(formatTabletHolidayNotice(HOLIDAY, NOW)).toBe("Hoy es día no laborable: Navidad.");
    expect(formatTabletHolidayNotice({ ...HOLIDAY, name: " Navidad " }, NOW)).toBe(
      "Hoy es día no laborable: Navidad.",
    );
    expect(formatTabletHolidayNotice({ ...HOLIDAY, name: "" }, NOW)).toBe("Hoy es día no laborable.");
  });

  it("sin feriado, laborable o al cambiar de día (RD): null", () => {
    expect(formatTabletHolidayNotice(null, NOW)).toBeNull();
    expect(formatTabletHolidayNotice({ ...HOLIDAY, working: true }, NOW)).toBeNull();
    // 25-dic 23:59 RD sigue; 26-dic 00:00 RD ya no.
    expect(formatTabletHolidayNotice(HOLIDAY, new Date("2026-12-26T03:59:00Z"))).not.toBeNull();
    expect(formatTabletHolidayNotice(HOLIDAY, new Date("2026-12-26T04:00:00Z"))).toBeNull();
  });
});

describe("prueba de vida fallida (reason liveness)", () => {
  const LIVENESS = { type: "fail", reason: "liveness" } as const;

  it("texto propio; el no reconocido mantiene el suyo", () => {
    expect(LIVENESS_FAILED_MESSAGE).toBe(
      "No pudimos verificar tu rostro. Mira de frente a la cámara, con buena luz.",
    );
    const liveness = run({ type: "start" }, LIVENESS);
    expect(liveness.flow).toEqual({ state: "idle", attempts: 1, failReason: "liveness" });
    expect(getFailedAttemptMessage(liveness.flow)).toBe(
      "No pudimos verificar tu rostro. Mira de frente a la cámara, con buena luz. Te queda 1 intento.",
    );
    const noMatch = run({ type: "start" }, { type: "fail" });
    expect(noMatch.flow).toEqual({ state: "idle", attempts: 1 });
    expect(getFailedAttemptMessage(noMatch.flow)).toBe("No te reconocimos. Te queda 1 intento.");
  });

  it("start y cancelar conservan el motivo; un fallo sin motivo lo borra", () => {
    const cancelled = run({ type: "start" }, LIVENESS, { type: "start" }, { type: "cancel" });
    expect(cancelled.flow).toEqual({ state: "idle", attempts: 1, failReason: "liveness" });
    expect(getFailedAttemptMessage(cancelled.flow)).toBe(`${LIVENESS_FAILED_MESSAGE} Te queda 1 intento.`);
    const reset = run({ type: "start" }, LIVENESS, { type: "start" }, { type: "fail" });
    expect(reset.flow).toEqual({ state: "blocked", attempts: 2 });
  });

  it("punchFailed con reason liveness", () => {
    const machine = run(
      { type: "start" },
      { type: "identified", identity: IDENTITY, action: ACTION },
      { type: "punchFailed", reason: "liveness" },
    );
    expect(machine).toEqual({
      flow: { state: "idle", attempts: 1, failReason: "liveness" },
      session: null,
    });
  });

  it("dos fallos de prueba de vida → blocked", () => {
    expect(run({ type: "start" }, LIVENESS, { type: "start" }, LIVENESS).flow).toEqual({
      state: "blocked",
      attempts: 2,
      failReason: "liveness",
    });
  });

  it("attemptsExpired vuelve al inicio sin motivo", () => {
    expect(run({ type: "start" }, LIVENESS, { type: "attemptsExpired" })).toEqual(
      INITIAL_TABLET_PUNCH_MACHINE,
    );
  });
});

describe("getMissingTabletPermissions", () => {
  const granted = { granted: true, canAskAgain: true };
  const askable = { granted: false, canAskAgain: true };
  const denied = { granted: false, canAskAgain: false };
  const required = { locationRequired: true, readIncomplete: false };
  const optional = { locationRequired: false, readIncomplete: false };

  it("sin leer todavía → null", () => {
    expect(getMissingTabletPermissions({ camera: null, location: granted, ...required })).toBeNull();
    expect(getMissingTabletPermissions({ camera: granted, location: null, ...required })).toBeNull();
  });

  it("todo concedido → lista vacía", () => {
    expect(getMissingTabletPermissions({ camera: granted, location: granted, ...required })).toEqual([]);
  });

  it("lista lo que falta, cámara primero", () => {
    expect(getMissingTabletPermissions({ camera: denied, location: askable, ...required })).toEqual([
      { kind: "camera", canAskAgain: false },
      { kind: "location", canAskAgain: true },
    ]);
    expect(getMissingTabletPermissions({ camera: granted, location: denied, ...required })).toEqual([
      { kind: "location", canAskAgain: false },
    ]);
  });

  it("sin isValidLocation en la compañía la ubicación no se exige ni se espera", () => {
    expect(getMissingTabletPermissions({ camera: granted, location: denied, ...optional })).toEqual([]);
    expect(getMissingTabletPermissions({ camera: granted, location: null, ...optional })).toEqual([]);
    expect(getMissingTabletPermissions({ camera: askable, location: null, ...optional })).toEqual([
      { kind: "camera", canAskAgain: true },
    ]);
  });

  it("lectura sin respuesta (tope o error) → pantalla de permisos con lo que no se pudo leer", () => {
    expect(PERMISSIONS_READ_TIMEOUT_MS).toBe(5000);
    expect(
      getMissingTabletPermissions({ camera: null, location: null, locationRequired: true, readIncomplete: true }),
    ).toEqual([
      { kind: "camera", canAskAgain: true },
      { kind: "location", canAskAgain: true },
    ]);
    expect(
      getMissingTabletPermissions({ camera: granted, location: null, locationRequired: true, readIncomplete: true }),
    ).toEqual([{ kind: "location", canAskAgain: true }]);
    expect(
      getMissingTabletPermissions({ camera: null, location: null, locationRequired: false, readIncomplete: true }),
    ).toEqual([{ kind: "camera", canAskAgain: true }]);
  });

  it("Conceder solo si alguno se puede pedir", () => {
    expect(canAskTabletPermissions([{ kind: "camera", canAskAgain: false }])).toBe(false);
    expect(
      canAskTabletPermissions([
        { kind: "camera", canAskAgain: false },
        { kind: "location", canAskAgain: true },
      ]),
    ).toBe(true);
    expect(canAskTabletPermissions([])).toBe(false);
  });
});

describe("kiosco", () => {
  it("salida oculta: pulsación larga de 3 s", () => {
    expect(KIOSK_EXIT_HOLD_MS).toBe(3000);
  });

  it("el layout no pide ubicación al entrar en /tabletpunch", () => {
    expect(shouldPromptLocationOnEnter("/tabletpunch")).toBe(false);
    expect(shouldPromptLocationOnEnter("/punchinout")).toBe(true);
  });

  it("solo se bloquea la orientación con lado menor >= 600 dp", () => {
    expect(isTabletScreen(1280, 800)).toBe(true);
    expect(isTabletScreen(600, 1024)).toBe(true);
    expect(isTabletScreen(915, 412)).toBe(false);
    expect(isTabletScreen(599, 1280)).toBe(false);
  });

  it("regla de orientación de la app: tableta sin bloqueo, teléfono en vertical", () => {
    expect(getAppOrientationLock(1280, 800)).toBe("unlocked");
    expect(getAppOrientationLock(800, 1280)).toBe("unlocked");
    expect(getAppOrientationLock(600, 960)).toBe("unlocked");
    expect(getAppOrientationLock(412, 915)).toBe("portrait");
    expect(getAppOrientationLock(915, 412)).toBe("portrait");
    expect(getAppOrientationLock(599, 1280)).toBe("portrait");
  });

  it("/tabletpunch: horizontal solo en tableta; en teléfono no pide nada", () => {
    expect(getTabletPunchOrientation("unlocked")).toBe("landscape");
    expect(getTabletPunchOrientation("portrait")).toBeNull();
    expect(getTabletPunchOrientation(getAppOrientationLock(1280, 800))).toBe("landscape");
    expect(getTabletPunchOrientation(getAppOrientationLock(412, 915))).toBeNull();
  });
});
