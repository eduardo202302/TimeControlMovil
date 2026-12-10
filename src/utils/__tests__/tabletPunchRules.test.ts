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
  type TabletIdentifyResponse,
  type TabletMockScenarioId,
} from "../../constants/tabletPunchMockData";
import { getVisiblePunchCategories } from "../punchActionRules";
import {
  AUTO_RETURN_SECONDS,
  BLOCKED_MESSAGE,
  buildTabletPunchInput,
  canReturnToIdle,
  canStartRecognition,
  formatAttempt,
  formatPersonMeta,
  formatRDClock,
  formatRDLongDate,
  formatRDMarkedDay,
  formatRemainingAttempts,
  getAttemptNumber,
  getDisplayStatus,
  getInitials,
  getStatusTint,
  getTabletHistory,
  getTabletPunchDetail,
  getTabletPunchLayout,
  hasFailedAttempt,
  INITIAL_TABLET_PUNCH_FLOW,
  INITIAL_TABLET_PUNCH_MACHINE,
  MAX_FACE_ATTEMPTS,
  NO_ACTION_MESSAGE,
  isTabletPunchRejected,
  reduceTabletPunch,
  resolveTabletAction,
  ROTATE_TABLET_MESSAGE,
  TABLET_MIN_SIDE,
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

  it("POST rechazado: success false o Error de Imagen", () => {
    expect(isTabletPunchRejected({ success: false, data: { status: "A Tiempo" } })).toBe(true);
    expect(isTabletPunchRejected({ success: true, data: { status: "Error de Imagen" } })).toBe(true);
    expect(isTabletPunchRejected({ success: true, data: { status: "Tardanza" } })).toBe(false);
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
