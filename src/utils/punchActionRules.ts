import type { TodayHoliday, UserSchedule } from "../../types/typeStore/SchoolStoreType";
import type { BreakWindowConfig } from "../constants/breakWindow";
import { ADMIN_PUNCH_TYPE_MAP } from "./adminPunchRules";
import {
  findLastJornadaPunch,
  getWorkflowCategories,
  isAlmuerzoButtonVisible,
  isBreakVisible,
  isJornadaEndType,
  isJornadaStartType,
  isJornadaVisible,
  isRejectedJornadaAttempt,
  type ButtonVisibilityMinutes,
  type PunchCategory,
  type PunchEvent,
  type UserDayPermission,
} from "./punchRules";

export type PunchKind = "inicio" | "fin";

export const PUNCH_TYPE_LABELS: Record<string, string> = {
  InicioJornada: "Inicio Jornada",
  FinJornada: "Fin Jornada",
  InicioJornadaAdicional: "Inicio Jornada Adicional",
  FinJornadaAdicional: "Fin Jornada Adicional",
  InicioJornadaFH: "Inicio Jornada FH",
  FinJornadaFH: "Fin Jornada FH",
  InicioJornadaExtra: "Inicio Jornada Extra",
  FinJornadaExtra: "Fin Jornada Extra",
  InicioAlmuerzo: "Entrada Almuerzo",
  FinAlmuerzo: "Fin Almuerzo",
  InicioBreak: "Inicio Break",
  FinBreak: "Fin Break",
};

export interface PunchVisibilityInput {
  now: Date;
  schedule: UserSchedule | null;
  punches: PunchEvent[];
  permissions: UserDayPermission[];
  holiday: TodayHoliday | null;
  buttonVisibility: ButtonVisibilityMinutes;
  breakConfig: BreakWindowConfig;
  applyLunch: boolean;
  applyBreak: boolean;
}

export function getNextPunchKind(punches: PunchEvent[], category: PunchCategory): PunchKind {
  if (category === "Jornada") {
    const lastJornada = [...punches]
      .reverse()
      .find(
        (p) =>
          (isJornadaStartType(p.type) || isJornadaEndType(p.type)) &&
          !isRejectedJornadaAttempt(p),
      );
    return lastJornada && isJornadaStartType(lastJornada.type) ? "fin" : "inicio";
  }
  const types = ADMIN_PUNCH_TYPE_MAP[category];
  const last = [...punches]
    .reverse()
    .find(
      (p) =>
        (p.type === types.inicio || p.type === types.fin) &&
        p.status !== "Error de Imagen" &&
        p.status !== "Fuera de área",
    );
  if (!last) return "inicio";
  return last.type === types.inicio ? "fin" : "inicio";
}

export function getVisiblePunchCategories({
  now,
  schedule,
  punches,
  permissions,
  holiday,
  buttonVisibility,
  breakConfig,
  applyLunch,
  applyBreak,
}: PunchVisibilityInput): PunchCategory[] {
  const jornadaIniciada = isJornadaStartType(findLastJornadaPunch(punches)?.type ?? "");
  const workflowCategories = getWorkflowCategories(punches);
  return (["Jornada", "Break", "Almuerzo"] as PunchCategory[]).filter((cat) => {
    if (!jornadaIniciada && (cat === "Almuerzo" || cat === "Break")) return false;
    if (!workflowCategories.includes(cat)) return false;
    if (cat === "Almuerzo")
      return (
        applyLunch &&
        isAlmuerzoButtonVisible(
          now,
          schedule,
          getNextPunchKind(punches, "Almuerzo") === "inicio",
          buttonVisibility.lunchIn,
          buttonVisibility.lunchOut,
          punches,
          permissions,
          holiday,
        )
      );
    if (cat === "Break")
      return applyBreak && isBreakVisible(punches, now, schedule, breakConfig);
    return isJornadaVisible(
      now,
      schedule,
      getNextPunchKind(punches, "Jornada") === "inicio",
      buttonVisibility.workIn,
      buttonVisibility.workOut,
      punches,
      permissions,
      holiday,
    );
  });
}
