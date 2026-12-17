/// <reference types="jest" />
import {
  extractResetToken,
  PIN_SENT_MESSAGE,
  RECOVERY_FALLBACK_MESSAGE,
  resolveForgotPasswordStep,
  resolveRecoveryMessage,
} from "../forgotPasswordRules";

describe("resolveForgotPasswordStep", () => {
  it("data string (se ingresó un PIN) → paso 3 con el token", () => {
    expect(
      resolveForgotPasswordStep({ success: true, message: "ok", data: "jwt.token" }),
    ).toEqual({ step: 3, resetToken: "jwt.token" });
  });

  it("éxito sin data (usuario/email/teléfono, backend manda {}) → paso 2 con aviso", () => {
    expect(resolveForgotPasswordStep({ success: true, message: "ok", data: {} })).toEqual({
      step: 2,
      message: PIN_SENT_MESSAGE,
    });
    expect(resolveForgotPasswordStep({ success: true })).toEqual({
      step: 2,
      message: PIN_SENT_MESSAGE,
    });
  });

  it("éxito con data string vacío o en blanco → paso 2", () => {
    expect(resolveForgotPasswordStep({ success: true, data: "" }).step).toBe(2);
    expect(resolveForgotPasswordStep({ success: true, data: "   " }).step).toBe(2);
  });

  it("fallo → se queda en el paso 1 con el mensaje del backend", () => {
    expect(
      resolveForgotPasswordStep({ success: false, message: "Usuario incorrecto.", data: {} }),
    ).toEqual({ step: 1, error: "Usuario incorrecto." });
  });

  it("fallo con message no string (Error serializado {}) → texto de respaldo", () => {
    expect(resolveForgotPasswordStep({ success: false, message: {} })).toEqual({
      step: 1,
      error: RECOVERY_FALLBACK_MESSAGE,
    });
  });

  it("respuesta ausente → paso 1 con texto de respaldo", () => {
    expect(resolveForgotPasswordStep(null)).toEqual({
      step: 1,
      error: RECOVERY_FALLBACK_MESSAGE,
    });
    expect(resolveForgotPasswordStep(undefined).step).toBe(1);
  });

  it("success que no es true estricto (\"true\", 1) no avanza", () => {
    expect(resolveForgotPasswordStep({ success: "true", data: "t" }).step).toBe(1);
    expect(resolveForgotPasswordStep({ success: 1, data: "t" }).step).toBe(1);
  });
});

describe("extractResetToken", () => {
  it("solo devuelve el token si success y data es string no vacío", () => {
    expect(extractResetToken({ success: true, data: "abc" })).toBe("abc");
    expect(extractResetToken({ success: true, data: {} })).toBeNull();
    expect(extractResetToken({ success: true, data: "" })).toBeNull();
    expect(extractResetToken({ success: false, data: "abc" })).toBeNull();
    expect(extractResetToken(null)).toBeNull();
  });
});

describe("resolveRecoveryMessage", () => {
  it("string con contenido → tal cual", () => {
    expect(resolveRecoveryMessage("Pin incorrecto.")).toBe("Pin incorrecto.");
  });

  it("objeto, null, número o vacío → respaldo (nunca un objeto)", () => {
    for (const value of [{}, null, undefined, 42, "", "  ", new Error("x")]) {
      expect(resolveRecoveryMessage(value)).toBe(RECOVERY_FALLBACK_MESSAGE);
    }
  });
});
