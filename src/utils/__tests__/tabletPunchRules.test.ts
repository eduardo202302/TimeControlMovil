import {
  AUTO_RETURN_SECONDS,
  BLOCKED_DETAIL,
  BLOCKED_MESSAGE,
  cancelRecognition,
  canStartRecognition,
  formatAttempt,
  formatAutoReturn,
  formatRDClock,
  formatRDLongDate,
  formatRDMarkedDay,
  formatRemainingAttempts,
  getAttemptNumber,
  getTabletPunchLayout,
  hasFailedAttempt,
  INITIAL_TABLET_PUNCH_FLOW,
  MAX_FACE_ATTEMPTS,
  resetFlow,
  resolveRecognition,
  ROTATE_TABLET_MESSAGE,
  startRecognition,
  TABLET_MIN_SIDE,
  UNSUPPORTED_DEVICE_MESSAGE,
  type TabletPunchFlow,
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
    expect(AUTO_RETURN_SECONDS).toBe(5);
    expect(INITIAL_TABLET_PUNCH_FLOW).toEqual(idle);
    expect(BLOCKED_MESSAGE).toBe("Comuníquese con ADM");
    expect(BLOCKED_DETAIL).toBe(
      "Ya usaste los 2 intentos. No se puede registrar tu acceso desde esta tableta.",
    );
  });
});

describe("startRecognition", () => {
  it("idle → recognizing conservando los intentos", () => {
    expect(startRecognition(idle)).toEqual(recognizing);
    expect(startRecognition(idleFailed)).toEqual(recognizingLast);
  });

  it("blocked no se puede iniciar", () => {
    expect(canStartRecognition(blocked)).toBe(false);
    expect(startRecognition(blocked)).toBe(blocked);
  });

  it("recognizing y registered no cambian", () => {
    expect(canStartRecognition(recognizing)).toBe(false);
    expect(startRecognition(recognizing)).toBe(recognizing);
    expect(canStartRecognition(registered)).toBe(false);
    expect(startRecognition(registered)).toBe(registered);
  });
});

describe("resolveRecognition", () => {
  it("ok → registered y reinicia los intentos", () => {
    expect(resolveRecognition(recognizing, true)).toEqual(registered);
    expect(resolveRecognition(recognizingLast, true)).toEqual(registered);
  });

  it("primer fallo → idle con 1 intento", () => {
    expect(resolveRecognition(recognizing, false)).toEqual(idleFailed);
  });

  it("fallo al llegar al máximo → blocked", () => {
    expect(resolveRecognition(recognizingLast, false)).toEqual(blocked);
  });

  it("fuera de recognizing no cambia (resultado tardío tras cancelar)", () => {
    expect(resolveRecognition(idle, true)).toBe(idle);
    expect(resolveRecognition(idleFailed, false)).toBe(idleFailed);
    expect(resolveRecognition(registered, false)).toBe(registered);
    expect(resolveRecognition(blocked, true)).toBe(blocked);
  });
});

describe("cancelRecognition", () => {
  it("recognizing → idle sin sumar intento", () => {
    expect(cancelRecognition(recognizing)).toEqual(idle);
    expect(cancelRecognition(recognizingLast)).toEqual(idleFailed);
  });

  it("fuera de recognizing no cambia", () => {
    expect(cancelRecognition(idle)).toBe(idle);
    expect(cancelRecognition(registered)).toBe(registered);
    expect(cancelRecognition(blocked)).toBe(blocked);
  });
});

describe("resetFlow", () => {
  it("registered y blocked → idle con intentos en 0", () => {
    expect(resetFlow(registered)).toEqual(idle);
    expect(resetFlow(blocked)).toEqual(idle);
  });

  it("idle y recognizing no cambian", () => {
    expect(resetFlow(idleFailed)).toBe(idleFailed);
    expect(resetFlow(recognizing)).toBe(recognizing);
  });
});

describe("flujo completo", () => {
  it("dos fallos seguidos bloquean y solo reset vuelve a idle", () => {
    let flow = INITIAL_TABLET_PUNCH_FLOW;
    flow = resolveRecognition(startRecognition(flow), false);
    expect(flow).toEqual(idleFailed);
    flow = resolveRecognition(startRecognition(flow), false);
    expect(flow).toEqual(blocked);
    expect(startRecognition(flow)).toBe(flow);
    expect(resetFlow(flow)).toEqual(idle);
  });

  it("cancelar entre intentos no consume el intento restante", () => {
    let flow = resolveRecognition(startRecognition(idle), false);
    flow = cancelRecognition(startRecognition(flow));
    expect(flow).toEqual(idleFailed);
    expect(resolveRecognition(startRecognition(flow), true)).toEqual(registered);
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

  it("cuenta regresiva", () => {
    expect(formatAutoReturn(5)).toBe("Volviendo al inicio en 5 s");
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
  it("h:mm con a. m./p. m. en hora RD", () => {
    expect(formatRDClock(new Date("2026-12-07T13:05:00Z"))).toEqual({ time: "9:05", period: "a. m." });
    expect(formatRDClock(new Date("2026-12-08T03:30:00Z"))).toEqual({ time: "11:30", period: "p. m." });
    expect(formatRDClock(new Date("2026-12-06T04:00:00Z"))).toEqual({ time: "12:00", period: "a. m." });
    expect(formatRDClock(new Date("2026-12-07T16:00:00Z"))).toEqual({ time: "12:00", period: "p. m." });
  });

  it("fecha larga y día marcado en RD", () => {
    expect(formatRDLongDate(new Date("2026-12-08T03:30:00Z"))).toBe("Lunes, 7 de diciembre de 2026");
    expect(formatRDMarkedDay(new Date("2026-12-04T13:02:00Z"))).toBe("Viernes 4 dic.");
    expect(formatRDMarkedDay(new Date("2026-12-06T04:00:00Z"))).toBe("Domingo 6 dic.");
    expect(formatRDMarkedDay(new Date("2026-09-15T13:00:00Z"))).toBe("Martes 15 sep.");
  });
});
