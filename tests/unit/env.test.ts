import { describe, expect, it, vi } from "vitest";
import { parsePublicEnv } from "@/lib/env";

vi.mock("server-only", () => ({}));
const { parseServerEnv } = await import("@/lib/env.server");

const valid = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefgh.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
};

describe("parsePublicEnv", () => {
  it("acepta una configuración válida y aplica valores por defecto", () => {
    const env = parsePublicEnv(valid);
    expect(env.NEXT_PUBLIC_DEFAULT_TIMEZONE).toBe("America/Mexico_City");
    expect(env.NEXT_PUBLIC_QR_REFRESH_SECONDS).toBe(45);
    expect(env.NEXT_PUBLIC_APP_NAME).toBe("Checador Digital | NesAura Tech");
  });

  it("convierte el intervalo del QR a número", () => {
    expect(
      parsePublicEnv({ ...valid, NEXT_PUBLIC_QR_REFRESH_SECONDS: "30" })
        .NEXT_PUBLIC_QR_REFRESH_SECONDS,
    ).toBe(30);
  });

  it("rechaza URL inválida con mensaje en español", () => {
    expect(() => parsePublicEnv({ ...valid, NEXT_PUBLIC_SUPABASE_URL: "no-es-url" })).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL/,
    );
  });

  it("trata cadenas vacías como faltantes", () => {
    expect(() => parsePublicEnv({ ...valid, NEXT_PUBLIC_SUPABASE_ANON_KEY: "" })).toThrow(
      /Revisa tu archivo .env.local/,
    );
  });

  it("rechaza un intervalo de QR fuera de rango", () => {
    expect(() => parsePublicEnv({ ...valid, NEXT_PUBLIC_QR_REFRESH_SECONDS: "5" })).toThrow();
  });
});

describe("parseServerEnv", () => {
  it("exige la service role key", () => {
    expect(() => parseServerEnv({})).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("acepta una service role key", () => {
    expect(
      parseServerEnv({ SUPABASE_SERVICE_ROLE_KEY: "x".repeat(40) }).SUPABASE_SERVICE_ROLE_KEY,
    ).toHaveLength(40);
  });
});
