import { describe, expect, it } from "vitest";
import { inviteHashRedirect } from "@/lib/auth/invite-hash";

describe("inviteHashRedirect", () => {
  it("reenvía la sesión de una invitación a /bienvenida conservando el fragmento", () => {
    expect(inviteHashRedirect("#access_token=abc&refresh_token=def&type=invite")).toBe(
      "/bienvenida#access_token=abc&refresh_token=def&type=invite",
    );
  });

  it("reenvía también los errores de enlace (expirado o ya usado)", () => {
    expect(
      inviteHashRedirect("#error=access_denied&error_code=otp_expired&error_description=Expired"),
    ).toBe("/bienvenida#error=access_denied&error_code=otp_expired&error_description=Expired");
  });

  it("no hace nada sin fragmento o con fragmentos ajenos", () => {
    expect(inviteHashRedirect("")).toBeNull();
    expect(inviteHashRedirect("#")).toBeNull();
    expect(inviteHashRedirect("#seccion")).toBeNull();
    expect(inviteHashRedirect("#access_token=solo-uno")).toBeNull();
  });

  it("siempre devuelve una ruta interna, aunque el fragmento intente otra cosa", () => {
    const target = inviteHashRedirect("#access_token=a&refresh_token=b&next=//evil.example");
    expect(target?.startsWith("/bienvenida#")).toBe(true);
    expect(target?.startsWith("//")).toBe(false);
  });
});
