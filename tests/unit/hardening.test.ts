import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/auth/context";
import { jornadaErrorMessage, SELF_ACTION_MESSAGE } from "@/lib/jornada/errors";
import { redactText } from "@/lib/monitoring/scrub";
import { opsErrorMessage } from "@/lib/ops/errors";

describe("safeNextPath: nunca sale del sitio", () => {
  const origin = "https://checador.nesauratech.com";
  it.each(["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/\r\n/evil.com", "/a\\..\\evil", "https://evil.com", "evil.com"])(
    "%j → destino interno",
    (next) => {
      expect(new URL(safeNextPath(next, "/inicio"), origin).origin).toBe(origin);
      expect(safeNextPath(next, "/inicio")).toBe("/inicio");
    },
  );
  it("conserva rutas internas válidas", () => {
    expect(safeNextPath("/reportes?periodo=mes", "/inicio")).toBe("/reportes?periodo=mes");
  });
});

describe("mensaje al intentar corregir la asistencia propia", () => {
  const error = { code: "42501", message: "self_action_forbidden" };
  it("es específico en correcciones y en solicitudes", () => {
    expect(jornadaErrorMessage(error)).toBe(SELF_ACTION_MESSAGE);
    expect(opsErrorMessage(error)).toBe(SELF_ACTION_MESSAGE);
  });
});

describe("Sentry: identificadores oficiales", () => {
  it("oculta CURP y RFC, y deja intactos los identificadores técnicos", () => {
    const t = redactText("Key (curp)=(LOPA900101MGTPRN09) RFC XAXX010101000 id 11111111-1111-4111-8111-111111111111");
    expect(t).toBe("Key (curp)=([curp]) RFC [rfc] id 11111111-1111-4111-8111-111111111111");
  });
});
