import { describe, expect, it, vi } from "vitest";
import { confirmEmailLink, parseConfirmParams } from "@/lib/auth/confirm";

const TOKEN = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8";
const quiet = () => {};

describe("parseConfirmParams", () => {
  it("acepta recuperación y usa /restablecer por defecto", () => {
    expect(parseConfirmParams({ token_hash: TOKEN, type: "recovery" })).toEqual({
      tokenHash: TOKEN,
      type: "recovery",
      next: "/restablecer",
    });
  });

  it("acepta confirmación de correo y usa /onboarding por defecto", () => {
    expect(parseConfirmParams({ token_hash: TOKEN, type: "email" })?.next).toBe("/onboarding");
    expect(parseConfirmParams({ token_hash: TOKEN, type: "signup" })?.next).toBe("/onboarding");
  });

  it("respeta un destino interno", () => {
    expect(parseConfirmParams({ token_hash: TOKEN, type: "recovery", next: "/restablecer" })?.next).toBe(
      "/restablecer",
    );
  });

  it.each(["https://malo.com", "//malo.com", "/\\malo.com", "/auth/callback", "/login"])(
    "no redirige a destinos peligrosos (%s)",
    (next) => {
      expect(parseConfirmParams({ token_hash: TOKEN, type: "recovery", next })?.next).toBe("/restablecer");
    },
  );

  it.each([
    [{ token_hash: null, type: "recovery" }],
    [{ token_hash: TOKEN, type: null }],
    [{ token_hash: TOKEN, type: "invite" }],
    [{ token_hash: TOKEN, type: "magiclink" }],
    [{ token_hash: "corto", type: "recovery" }],
    [{ token_hash: "con espacios y <script>", type: "recovery" }],
  ])("rechaza entradas inválidas %j", (input) => {
    expect(parseConfirmParams(input)).toBeNull();
  });
});

describe("confirmEmailLink", () => {
  it("verifica el token y devuelve el destino", async () => {
    const verify = vi.fn().mockResolvedValue({ error: null });
    const r = await confirmEmailLink({ token_hash: TOKEN, type: "recovery" }, verify, quiet);
    expect(r).toEqual({ ok: true, next: "/restablecer" });
    expect(verify).toHaveBeenCalledWith({ token_hash: TOKEN, type: "recovery" });
  });

  it("falla si Supabase rechaza el token (vencido o ya usado)", async () => {
    const verify = vi.fn().mockResolvedValue({ error: new Error("otp_expired") });
    expect(await confirmEmailLink({ token_hash: TOKEN, type: "email" }, verify, quiet)).toEqual({ ok: false });
  });

  it("falla si la verificación lanza una excepción", async () => {
    const verify = vi.fn().mockRejectedValue(new Error("red"));
    expect(await confirmEmailLink({ token_hash: TOKEN, type: "email" }, verify, quiet)).toEqual({ ok: false });
  });

  it("no llama a Supabase si los parámetros son inválidos", async () => {
    const verify = vi.fn();
    expect(await confirmEmailLink({ token_hash: "x", type: "recovery" }, verify, quiet)).toEqual({ ok: false });
    expect(verify).not.toHaveBeenCalled();
  });
});
