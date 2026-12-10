import type { UserSchedule } from "../../types/typeStore/SchoolStoreType";
import { RD_UTC_OFFSET, WEEK_DAYS, type PunchEvent, type Tag } from "../utils/punchRules";

export interface TabletLivenessSession {
  sessionId: string;
  region: string;
  credentials: Record<string, string>;
}

export interface TabletSchoolUser {
  id: number;
  code: string | null;
  user: { id: number; fullName: string };
  role: { id: number; name: string };
  photourl: string | null;
  isActive: boolean;
}

export interface TabletIdentifyResponse {
  schoolUser: TabletSchoolUser;
  userSchedules: UserSchedule[];
  punchesToday: PunchEvent[];
}

export interface TabletPunchRequest {
  type: string;
  status: string;
  schoolUserId: number;
  sessionId: string;
  latitude: number;
  longitude: number;
  schedule: unknown;
  tagId?: number;
}

export interface TabletPunchResponse {
  success: boolean;
  message?: string;
  data: { status: string };
}

export const MOCK_SCHOOL_USER: TabletSchoolUser = {
  id: 1042,
  code: null,
  user: { id: 2042, fullName: "María Fernández" },
  role: { id: 7, name: "Supervisora de Tienda" },
  photourl: null,
  isActive: true,
};

export const MOCK_USER_SCHEDULES: UserSchedule[] = Object.values(WEEK_DAYS).map((weekDay, i) => ({
  id: i + 1,
  weekDay,
  workEntryTime: "08:00",
  workExitTime: "17:00",
  lunchEntryTime: "12:00",
  lunchExitTime: "13:00",
}));

const MOCK_BREAK_CATEGORY = { id: 90, name: "Tipos de Break" };

export const MOCK_BREAK_TAGS: Tag[] = ["Baño", "Merienda", "Llamada personal", "Diligencia"].map(
  (name, i) => ({ id: 901 + i, name, category: MOCK_BREAK_CATEGORY }),
);

export const MOCK_COMPANY_SETTINGS: Record<string, unknown> = {
  lblWorkTimeIn: 10,
  lblWorkTimeOut: 10,
  lblLunchTimeIn: 5,
  lblLunchTimeOut: 5,
  isApplyLunch: true,
  isApplyBreak: true,
};

export const MOCK_USER_SETTINGS: Record<string, unknown> = {
  isApplyLunch: true,
  isApplyBreak: true,
};

const MOCK_DAY = "2026-12-09";

const rdAt = (time: string): string => `${MOCK_DAY}T${time}${RD_UTC_OFFSET}`;

const punch = (id: number, type: string, time: string, extra: Partial<PunchEvent> = {}): PunchEvent => ({
  id,
  type,
  status: "A Tiempo",
  createdDate: rdAt(time),
  schoolUserId: MOCK_SCHOOL_USER.id,
  ...extra,
});

const INICIO_JORNADA = punch(1, "InicioJornada", "08:12:37", { status: "Tardanza" });
const INICIO_BREAK = punch(2, "InicioBreak", "10:30:15", {
  tagId: 902,
  tag: { id: 902, name: "Merienda", categoryId: MOCK_BREAK_CATEGORY.id },
});
const FIN_BREAK = punch(3, "FinBreak", "10:45:00");
const INICIO_ALMUERZO = punch(4, "InicioAlmuerzo", "12:02:00");
const FIN_ALMUERZO = punch(5, "FinAlmuerzo", "13:00:00");

export type TabletMockScenarioId =
  | "inicio-jornada"
  | "inicio-break"
  | "fin-break"
  | "inicio-almuerzo"
  | "fin-almuerzo"
  | "fin-jornada"
  | "choque-almuerzo-break"
  | "choque-fin-jornada-break"
  | "sin-accion";

export interface TabletMockScenario {
  nowRD: string;
  punchesToday: PunchEvent[];
  companySettings: Record<string, unknown>;
  status: string;
}

const scenario = (
  time: string,
  punchesToday: PunchEvent[],
  status = "A Tiempo",
  settings: Record<string, unknown> = {},
): TabletMockScenario => ({
  nowRD: rdAt(time),
  punchesToday,
  companySettings: { ...MOCK_COMPANY_SETTINGS, ...settings },
  status,
});

export const TABLET_MOCK_SCENARIOS: Record<TabletMockScenarioId, TabletMockScenario> = {
  "inicio-jornada": scenario("08:12:37", [], "Tardanza"),
  "inicio-break": scenario("10:30:15", [INICIO_JORNADA]),
  "fin-break": scenario("10:45:00", [INICIO_JORNADA, INICIO_BREAK]),
  "inicio-almuerzo": scenario("12:02:00", [INICIO_JORNADA, INICIO_BREAK, FIN_BREAK]),
  "fin-almuerzo": scenario("13:00:00", [INICIO_JORNADA, INICIO_BREAK, FIN_BREAK, INICIO_ALMUERZO]),
  "fin-jornada": scenario("17:01:00", [
    INICIO_JORNADA,
    INICIO_BREAK,
    FIN_BREAK,
    INICIO_ALMUERZO,
    FIN_ALMUERZO,
  ]),
  "choque-almuerzo-break": scenario("11:57:00", [INICIO_JORNADA]),
  "choque-fin-jornada-break": scenario(
    "16:55:00",
    [INICIO_JORNADA, INICIO_ALMUERZO, FIN_ALMUERZO],
    "A Tiempo",
    { breakHideBeforeExitMinutes: 0 },
  ),
  "sin-accion": scenario("06:00:00", []),
};
