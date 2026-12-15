/**
 * Rutas reales de `src/app/(app)/` (sin el grupo). `role.defaultMenu.path`
 * viene del backend y puede apuntar a una ruta solo-webapp (p. ej. "/roles")
 * o venir vacío — cualquiera de esos casos produciría "Unmatched Route" si
 * se navegara tal cual.
 */
export const VALID_MOBILE_PATHS: Set<string> = new Set([
  "/home",
  "/dashboard",
  "/attendancetaking",
  "/adminattendancetaking",
  "/tardiness",
  "/punchinout",
  "/timeoffscreen",
  "/mypermissions",
  "/parentsexcusesscreen",
  "/timeoff",
  "/adminpunchinout",
  "/permissions",
  "/excuses",
  "/myexcuses",
  "/holidays",
  "/users",
  "/reportfault",
  "/followup",
  "/tabletpunch",
]);

export const DEFAULT_MOBILE_PATH = "/punchinout";

/**
 * `defaultMenu.path` del backend → ruta mobile válida; si no, el primer ítem
 * del menú (`initialPath`) si es válido; si no, el fallback.
 */
export function resolveMobilePath(
  defaultMenuPath?: string | null,
  initialPath?: string | null,
): string {
  for (const path of [defaultMenuPath, initialPath]) {
    if (path && VALID_MOBILE_PATHS.has(path)) return path;
  }
  return DEFAULT_MOBILE_PATH;
}
