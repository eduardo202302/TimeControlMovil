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
import {
  ATTEMPTS_RESET_SECONDS,
  AUTO_RETURN_SECONDS,
  BLOCKED_MESSAGE,
  BREAK_NOT_AVAILABLE_MESSAGE,
  buildTabletPunchInput,
  CAMERA_RELEASE_MS,
  CAMERA_RELEASE_NOT_READY_MS,
  canReturnToIdle,
  canStartRecognition,
  classifyLivenessError,
  formatAttempt,
  formatPersonMeta,
  formatRDClock,
  formatRDLongDate,
  formatRDMarkedDay,
  FRAME_CAPTURE_TIMEOUT_MS,
  FRAME_FADE_MS,
  formatRemainingAttempts,
  getAttemptNumber,
  getHandoffStage,
  getCapturePhase,
  getCaptureSteps,
  getCameraAccess,
  getCameraWaitMs,
  getIdleBand,
  getPreviewReleaseMs,
  getDisplayStatus,
  getInitials,
  getStatusTint,
  getTabletHistory,
  getTabletPunchDetail,
  getTabletPunchLayout,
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
  isVerificationUnavailable,
  LOCATION_UNAVAILABLE_MESSAGE,
  parseDevCoordinates,
  MAX_FACE_ATTEMPTS,
  NO_ACTION_MESSAGE,
  PREPARING_CAMERA_MESSAGE,
  PREVIEW_IDLE_SECONDS,
  REASON_TIMEOUT_SECONDS,
  reduceTabletPunch,
  resolveIdleTap,
  resolveTabletAction,
  ROTATE_TABLET_MESSAGE,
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

  it("sin settings del usuario no hay Almuerzo ni Break", () => {
    const input = buildTabletPunchInput({
      now: new Date(TABLET_MOCK_SCENARIOS["choque-almuerzo-break"].nowRD),
      userSchedules: MOCK_USER_SCHEDULES,
      punchesToday: TABLET_MOCK_SCENARIOS["choque-almuerzo-break"].punchesToday,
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
    const machine = reduceTabletPunch(reason, {
      type: "punchMessage",
      message: BREAK_NOT_AVAILABLE_MESSAGE,
    });
    expect(machine.flow).toEqual({ state: "idle", attempts: 1, message: BREAK_NOT_AVAILABLE_MESSAGE });
    expect(canStartRecognition(machine.flow)).toBe(true);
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
    expect(BREAK_NOT_AVAILABLE_MESSAGE).toBe("El Break todavía no está disponible en la tableta.");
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

  it("acceso: producción, error de vista previa o sin permiso → unavailable", () => {
    const granted = { granted: true, canAskAgain: true };
    expect(getCameraAccess({ liveCapture: false, previewFailed: false, permission: granted })).toBe(
      "unavailable",
    );
    expect(getCameraAccess({ liveCapture: true, previewFailed: true, permission: granted })).toBe(
      "unavailable",
    );
    expect(getCameraAccess({ liveCapture: true, previewFailed: false, permission: null })).toBe(
      "unavailable",
    );
    expect(
      getCameraAccess({
        liveCapture: true,
        previewFailed: false,
        permission: { granted: false, canAskAgain: false },
      }),
    ).toBe("unavailable");
  });

  it("acceso: con permiso → granted; pendiente → askable", () => {
    expect(
      getCameraAccess({
        liveCapture: true,
        previewFailed: false,
        permission: { granted: true, canAskAgain: false },
      }),
    ).toBe("granted");
    expect(
      getCameraAccess({
        liveCapture: true,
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
