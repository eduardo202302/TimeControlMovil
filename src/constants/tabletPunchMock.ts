import type { MenuTree } from "../../utils/resolveRoute";
import type { EmployeeOption } from "../utils/adminPunchRules";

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

const MOCK_FACE_DELAY_MS = 2500;

export const MOCK_EMPLOYEE: EmployeeOption = {
  schoolUserId: 1042,
  fullName: "María Fernández",
  roleName: "Empleado",
  code: null,
  photourl: null,
  email: null,
  phone: null,
};

export const MOCK_EMPLOYEE_INITIALS = "MF";

export const MOCK_PUNCH_TYPE_LABEL = "Inicio Jornada";
export const MOCK_PUNCH_STATUS = "A Tiempo";

export const MOCK_PROFILE_MOVES = {
  instruction: "Gira la cabeza a la izquierda",
  done: 2,
  total: 3,
};

export function mockIdentifyByFace(
  signal: AbortSignal,
): Promise<EmployeeOption | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(
      () => resolve(MOCK_FACE_RESULT === "ok" ? MOCK_EMPLOYEE : null),
      MOCK_FACE_DELAY_MS,
    );
    signal.addEventListener("abort", () => clearTimeout(timer));
  });
}
