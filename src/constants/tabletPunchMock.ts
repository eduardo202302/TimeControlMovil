import type { MenuTree } from "../../utils/resolveRoute";
import type {
  PunchTabletResult,
  TabletIdentifyResponse,
  TabletPunchRequest,
} from "../utils/tabletPunchApi";
import {
  MOCK_SCHOOL_USER,
  MOCK_USER_SCHEDULES,
  TABLET_MOCK_SCENARIOS,
  type TabletLivenessSession,
  type TabletMockScenarioId,
} from "./tabletPunchMockData";

export * from "./tabletPunchMockData";

export const TABLET_PUNCH_TEMP_MENU_ENABLED = __DEV__;

export const TABLET_PUNCH_TEMP_MENU: MenuTree[] = [
  {
    parent: {
      id: -9101,
      parentId: null,
      order: 9101,
      name: "Reconocimiento Facial",
      icon: "face scan",
      path: "/tabletpunch",
      type: "menu",
    },
    children: [],
  },
];

export const MOCK_FACE_RESULT: "ok" | "fail" = "ok";

export const MOCK_SCENARIO: TabletMockScenarioId = "inicio-jornada";

const MOCK_FACE_DELAY_MS = 2500;
const MOCK_NETWORK_DELAY_MS = 400;

function mockDelay<T>(value: T, ms: number, signal: AbortSignal): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(value), ms);
    signal.addEventListener("abort", () => clearTimeout(timer));
  });
}

export function mockStartLivenessSession(signal: AbortSignal): Promise<TabletLivenessSession> {
  return mockDelay(
    { sessionId: `mock-${MOCK_SCHOOL_USER.id}`, region: "us-east-1", credentials: {} },
    MOCK_NETWORK_DELAY_MS,
    signal,
  );
}

export function mockIdentifyByFace(
  sessionId: string,
  signal: AbortSignal,
): Promise<TabletIdentifyResponse | null> {
  return mockDelay(
    MOCK_FACE_RESULT === "ok"
      ? {
          schoolUser: MOCK_SCHOOL_USER,
          userSchedules: MOCK_USER_SCHEDULES,
          punchesToday: TABLET_MOCK_SCENARIOS[MOCK_SCENARIO].punchesToday,
          permissionsToday: [],
          openDayEvents: [],
        }
      : null,
    MOCK_FACE_DELAY_MS,
    signal,
  );
}

export function mockCreateTabletPunch(
  request: TabletPunchRequest,
  signal: AbortSignal,
): Promise<PunchTabletResult> {
  return mockDelay(
    {
      ok: true,
      event: {
        id: 0,
        type: request.type,
        status: TABLET_MOCK_SCENARIOS[MOCK_SCENARIO].status,
        createdDate: new Date().toISOString(),
        schoolUserId: request.schoolUserId,
      },
    },
    MOCK_NETWORK_DELAY_MS,
    signal,
  );
}
