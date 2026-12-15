import { DEFAULT_MOBILE_PATH, resolveMobilePath } from "../../constants/mobileRoutes";

describe("resolveMobilePath", () => {
  it("defaultMenu válido → defaultMenu", () => {
    expect(resolveMobilePath("/users", "/tabletpunch")).toBe("/users");
  });

  it.each([null, undefined, "", "/roles"])(
    "defaultMenu no válido (%p) e initialPath válido → initialPath",
    (defaultMenuPath) => {
      expect(resolveMobilePath(defaultMenuPath, "/tabletpunch")).toBe("/tabletpunch");
    },
  );

  it.each([null, undefined, "", "/unauthorized"])(
    "ninguno válido (initialPath %p) → fallback",
    (initialPath) => {
      expect(resolveMobilePath("/roles", initialPath)).toBe(DEFAULT_MOBILE_PATH);
    },
  );

  it("sin initialPath se comporta como antes", () => {
    expect(resolveMobilePath("/tabletpunch")).toBe("/tabletpunch");
    expect(resolveMobilePath(undefined)).toBe(DEFAULT_MOBILE_PATH);
  });

  it("/livenessdebug ya no es una ruta válida", () => {
    expect(resolveMobilePath("/livenessdebug")).toBe(DEFAULT_MOBILE_PATH);
  });
});
