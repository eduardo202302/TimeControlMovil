import type { MenuTree } from "../../utils/resolveRoute";

export const LIVENESS_DEBUG_TEMP_MENU_ENABLED = __DEV__;

export const LIVENESS_DEBUG_TEMP_MENU: MenuTree[] = [
  {
    parent: {
      id: -9201,
      parentId: null,
      order: 9201,
      name: "Prueba Liveness",
      icon: "face scan",
      path: "/livenessdebug",
      type: "menu",
    },
    children: [],
  },
];
