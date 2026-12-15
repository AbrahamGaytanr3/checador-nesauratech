import { describe, expect, it } from "vitest";
import { mapCreateCompanyError } from "@/lib/auth/errors";
import { createRateLimiter, retryMessage } from "@/lib/security/rate-limit";
import { hasAuthCookie, isProtectedPath } from "@/lib/supabase/session";
import {
  companySettingsSchema,
  fieldErrors,
  loginSchema,
  onboardingSchema,
  profileNameSchema,
  resetPasswordSchema,
  signupSchema,
} from "@/lib/validation/auth";

const validSignup = {
  fullName: "Ana Martínez",
  email: "  Ana@Ejemplo.MX ",
  password: "una-clave-segura",
  companyName: "Panadería Sol",
  branchName: "Matriz",
  timezone: "America/Mexico_City",
  acceptTerms: "on",
};

describe("signupSchema", () => {
  it("acepta datos válidos y normaliza el correo", () => {
    const r = signupSchema.safeParse(validSignup);
    expect(r.success).toBe(true);
    expect(r.data?.email).toBe("ana@ejemplo.mx");
  });

  it("exige contraseña de 10+ caracteres", () => {
    const r = signupSchema.safeParse({ ...validSignup, password: "corta123" });
    expect(r.success).toBe(false);
    expect(fieldErrors(r.error!).password).toMatch(/10 caracteres/);
  });

  it("exige aceptar aviso y términos", () => {
    const { acceptTerms: _omit, ...rest } = validSignup;
    void _omit;
    const r = signupSchema.safeParse(rest);
    expect(fieldErrors(r.error!).acceptTerms).toMatch(/aceptar/);
  });

  it("rechaza zonas horarias con formato inválido", () => {
    expect(signupSchema.safeParse({ ...validSignup, timezone: "x; drop table" }).success).toBe(
      false,
    );
  });
});

describe("otros esquemas", () => {
  it("login exige correo válido", () => {
    expect(loginSchema.safeParse({ email: "no-es-correo", password: "x" }).success).toBe(false);
  });

  it("restablecer exige que coincidan", () => {
    const r = resetPasswordSchema.safeParse({
      password: "una-clave-segura",
      confirm: "otra-clave-segura",
    });
    expect(fieldErrors(r.error!).confirm).toMatch(/no coinciden/);
  });

  it("razón social vacía se guarda como null", () => {
    const r = companySettingsSchema.parse({
      name: "Sol",
      legalName: "  ",
      timezone: "America/Cancun",
    });
    expect(r.legalName).toBeNull();
  });
});

describe("rate limiter", () => {
  it("bloquea al pasar el límite y se libera al terminar la ventana", () => {
    let t = 0;
    const check = createRateLimiter({ limit: 2, windowMs: 1000 }, () => t);
    expect(check("ip").allowed).toBe(true);
    expect(check("ip").allowed).toBe(true);
    const blocked = check("ip");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(1000);
    expect(check("otra-ip").allowed).toBe(true);
    t = 1000;
    expect(check("ip").allowed).toBe(true);
  });

  it("mensaje en minutos", () => {
    expect(retryMessage(30_000)).toMatch(/1 minuto/);
    expect(retryMessage(5 * 60_000)).toMatch(/5 minutos/);
  });
});

describe("errores de fn_create_company", () => {
  it.each([
    [{ code: "23505", message: "user_already_has_company" }, "already_has_company"],
    [{ code: "22023", message: 'time zone "Marte" not recognized' }, "invalid_timezone"],
    [{ code: "28000", message: "not_authenticated" }, "not_authenticated"],
    [{ code: "XX000", message: "otro" }, "unknown"],
  ])("%o → %s", (err, kind) => {
    expect(mapCreateCompanyError(err).kind).toBe(kind);
  });
});

describe("proxy: rutas protegidas y cookie de sesión", () => {
  it.each([
    ["/panel", true],
    ["/personal/123", true],
    ["/inicio", true],
    ["/onboarding", true],
    ["/auditoria", true],
    ["/horarios/nuevo", true],
    ["/login", false],
    ["/registro", false],
    ["/panelito", false],
    ["/", false],
  ])("%s protegida=%s", (path, expected) => {
    expect(isProtectedPath(path)).toBe(expected);
  });

  it("detecta la cookie sb-<ref>-auth-token (también partida)", () => {
    expect(hasAuthCookie(["sb-abc-auth-token"])).toBe(true);
    expect(hasAuthCookie(["sb-abc-auth-token.0", "sb-abc-auth-token.1"])).toBe(true);
    expect(hasAuthCookie(["sb-abc-auth-token-code-verifier"])).toBe(false);
    expect(hasAuthCookie(["otra"])).toBe(false);
  });
});

describe("nombre del administrador", () => {
  const base = { companyName: "Distribuidora Ejemplo", branchName: "Matriz", timezone: "America/Mexico_City" };
  it("el alta de empresa exige el nombre completo", () => {
    expect(onboardingSchema.safeParse(base).success).toBe(false);
    const ok = onboardingSchema.safeParse({ ...base, fullName: "  Abraham Gaytán  " });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.fullName).toBe("Abraham Gaytán");
  });
  it("rechaza nombres demasiado cortos o largos", () => {
    expect(profileNameSchema.safeParse({ fullName: "A" }).success).toBe(false);
    expect(profileNameSchema.safeParse({ fullName: "x".repeat(161) }).success).toBe(false);
    expect(profileNameSchema.safeParse({ fullName: "Ana Torres" }).success).toBe(true);
  });
});
