import type { TodayHoliday, UserSchedule } from "../../../types/typeStore/SchoolStoreType";
import { getBreakWindowConfig } from "../../constants/breakWindow";
import {
  getNextPunchKind,
  getVisiblePunchCategories,
  PUNCH_TYPE_LABELS,
  type PunchVisibilityInput,
} from "../punchActionRules";
import type { PunchEvent } from "../punchRules";

const rd = (h: number, m = 0): Date => new Date(Date.UTC(2026, 11, 9, h + 4, m));

let nextId = 1;
const at = (type: string, h: number, m: number, extra: Partial<PunchEvent> = {}): PunchEvent => ({
  id: nextId++,
  type,
  status: "A Tiempo",
  createdDate: rd(h, m).toISOString(),
  ...extra,
});

const SCHEDULE: UserSchedule = {
  id: 1,
  weekDay: "Miércoles",
  workEntryTime: "08:00",
  workExitTime: "17:00",
  lunchEntryTime: "12:00",
  lunchExitTime: "13:00",
};

const input = (
  h: number,
  m: number,
  punches: PunchEvent[],
  over: Partial<PunchVisibilityInput> = {},
): PunchVisibilityInput => ({
  now: rd(h, m),
  schedule: SCHEDULE,
  punches,
  permissions: [],
  holiday: null,
  buttonVisibility: { workIn: 10, workOut: 10, lunchIn: 5, lunchOut: 5 },
  breakConfig: getBreakWindowConfig(),
  applyLunch: true,
  applyBreak: true,
  ...over,
});

const visible = (h: number, m: number, punches: PunchEvent[], over?: Partial<PunchVisibilityInput>) =>
  getVisiblePunchCategories(input(h, m, punches, over));

const HOLIDAY: TodayHoliday = { id: 1, name: "Feriado", holidayDate: "2026-12-09", working: false };

describe("getNextPunchKind", () => {
  it("sin ponches → inicio en todas las categorías", () => {
    expect(getNextPunchKind([], "Jornada")).toBe("inicio");
    expect(getNextPunchKind([], "Almuerzo")).toBe("inicio");
    expect(getNextPunchKind([], "Break")).toBe("inicio");
  });

  it("jornada: los tres tipos de inicio abren y los de fin cierran", () => {
    expect(getNextPunchKind([at("InicioJornada", 8, 0)], "Jornada")).toBe("fin");
    expect(getNextPunchKind([at("InicioJornadaFH", 8, 0)], "Jornada")).toBe("fin");
    expect(
      getNextPunchKind([at("InicioJornada", 8, 0), at("FinJornada", 17, 0)], "Jornada"),
    ).toBe("inicio");
    expect(
      getNextPunchKind(
        [at("InicioJornada", 8, 0), at("FinJornada", 17, 0), at("InicioJornadaAdicional", 18, 0)],
        "Jornada",
      ),
    ).toBe("fin");
  });

  it("jornada: ignora intentos rechazados; Inválido solo en Adicional/FH", () => {
    expect(
      getNextPunchKind([at("InicioJornada", 8, 0, { status: "Error de Imagen" })], "Jornada"),
    ).toBe("inicio");
    expect(
      getNextPunchKind([at("InicioJornada", 8, 0, { status: "Inválido" })], "Jornada"),
    ).toBe("fin");
    expect(
      getNextPunchKind([at("InicioJornadaFH", 8, 0, { status: "Inválido" })], "Jornada"),
    ).toBe("inicio");
  });

  it("jornada: cuenta el InicioJornada marcado con hasOpenDay", () => {
    expect(
      getNextPunchKind([at("InicioJornada", 8, 0, { hasOpenDay: true })], "Jornada"),
    ).toBe("fin");
  });

  it("almuerzo y break: según el último ponche, sin Error de Imagen ni Fuera de área", () => {
    const punches = [at("InicioJornada", 8, 0), at("InicioAlmuerzo", 12, 0)];
    expect(getNextPunchKind(punches, "Almuerzo")).toBe("fin");
    expect(getNextPunchKind([...punches, at("FinAlmuerzo", 13, 0)], "Almuerzo")).toBe("inicio");
    expect(
      getNextPunchKind([at("InicioBreak", 10, 0, { status: "Fuera de área" })], "Break"),
    ).toBe("inicio");
    expect(
      getNextPunchKind([at("InicioBreak", 10, 0, { status: "Fuera de Horario" })], "Break"),
    ).toBe("fin");
  });
});

describe("getVisiblePunchCategories", () => {
  it("jornada sin iniciar: solo Jornada dentro de la ventana de entrada", () => {
    expect(visible(7, 45, [])).toEqual([]);
    expect(visible(7, 55, [])).toEqual(["Jornada"]);
    expect(visible(17, 0, [])).toEqual(["Jornada"]);
    expect(visible(17, 1, [])).toEqual([]);
  });

  it("jornada abierta: Break en su ventana, Almuerzo en la suya, Fin Jornada en la salida", () => {
    const punches = [at("InicioJornada", 8, 0)];
    expect(visible(8, 30, punches)).toEqual([]);
    expect(visible(10, 30, punches)).toEqual(["Break"]);
    expect(visible(11, 57, punches)).toEqual(["Break", "Almuerzo"]);
    expect(visible(12, 30, punches)).toEqual(["Almuerzo"]);
    expect(visible(14, 30, punches)).toEqual(["Break"]);
    expect(visible(16, 55, punches)).toEqual(["Jornada"]);
    expect(
      visible(16, 55, punches, {
        breakConfig: { ...getBreakWindowConfig(), endBeforeExit: 0 },
      }),
    ).toEqual(["Jornada", "Break"]);
  });

  it("applyLunch / applyBreak apagan su categoría", () => {
    const punches = [at("InicioJornada", 8, 0)];
    expect(visible(11, 57, punches, { applyLunch: false })).toEqual(["Break"]);
    expect(visible(11, 57, punches, { applyBreak: false })).toEqual(["Almuerzo"]);
  });

  it("almuerzo abierto: solo Almuerzo y solo dentro de la ventana de salida", () => {
    const punches = [at("InicioJornada", 8, 0), at("InicioAlmuerzo", 12, 2)];
    expect(visible(12, 30, punches)).toEqual([]);
    expect(visible(13, 0, punches)).toEqual(["Almuerzo"]);
    expect(visible(13, 10, punches)).toEqual([]);
  });

  it("almuerzo cerrado: no vuelve a aparecer", () => {
    const punches = [at("InicioJornada", 8, 0), at("InicioAlmuerzo", 12, 0), at("FinAlmuerzo", 12, 58)];
    expect(visible(12, 59, punches)).toEqual([]);
    expect(visible(14, 30, punches)).toEqual(["Break"]);
  });

  it("break abierto: solo Break, a cualquier hora", () => {
    const punches = [at("InicioJornada", 8, 0), at("InicioBreak", 10, 30)];
    expect(visible(10, 45, punches)).toEqual(["Break"]);
    expect(visible(16, 59, punches)).toEqual(["Break"]);
  });

  it("cooldown tras un FinBreak", () => {
    const punches = [at("InicioJornada", 8, 0), at("InicioBreak", 10, 30), at("FinBreak", 10, 45)];
    expect(visible(11, 0, punches)).toEqual([]);
    expect(visible(11, 20, punches)).toEqual(["Break"]);
  });

  it("sin horario: no hay Jornada para iniciar; con jornada abierta el Break queda libre", () => {
    expect(visible(9, 0, [], { schedule: null })).toEqual([]);
    expect(visible(10, 30, [at("InicioJornada", 8, 0)], { schedule: null })).toEqual(["Break"]);
  });

  it("feriado no laborable: no se inicia jornada; laborable sí", () => {
    expect(visible(8, 0, [], { holiday: HOLIDAY })).toEqual([]);
    expect(visible(8, 0, [], { holiday: { ...HOLIDAY, working: true } })).toEqual(["Jornada"]);
  });
});

describe("PUNCH_TYPE_LABELS", () => {
  it("etiquetas de admin", () => {
    expect(PUNCH_TYPE_LABELS.InicioAlmuerzo).toBe("Entrada Almuerzo");
    expect(PUNCH_TYPE_LABELS.FinAlmuerzo).toBe("Fin Almuerzo");
    expect(PUNCH_TYPE_LABELS.InicioJornadaAdicional).toBe("Inicio Jornada Adicional");
  });
});
