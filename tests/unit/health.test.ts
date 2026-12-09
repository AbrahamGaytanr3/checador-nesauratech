import { describe, expect, it } from "vitest";
import { checkHealth } from "@/lib/health/check";

const now = () => new Date("2026-12-09T07:00:00Z");
const quiet = () => {};

describe("checkHealth", () => {
  it("responde 200 y ok cuando la base contesta", async () => {
    const r = await checkHealth({ pingDatabase: async () => ({ error: null }), now, log: quiet });
    expect(r.httpStatus).toBe(200);
    expect(r.body).toEqual({
      status: "ok",
      checks: { app: "ok", database: "ok" },
      time: "2026-12-09T07:00:00.000Z",
    });
  });

  it("responde 503 y degraded si la base devuelve error", async () => {
    const r = await checkHealth({
      pingDatabase: async () => ({ error: { message: "secreto interno" } }),
      now,
      log: quiet,
    });
    expect(r.httpStatus).toBe(503);
    expect(r.body.status).toBe("degraded");
    expect(r.body.checks.database).toBe("error");
    expect(JSON.stringify(r.body)).not.toContain("secreto");
  });

  it("responde 503 si la consulta lanza una excepción (por ejemplo, falta la llave de servicio)", async () => {
    const r = await checkHealth({
      pingDatabase: async () => {
        throw new Error("SUPABASE_SERVICE_ROLE_KEY ausente");
      },
      now,
      log: quiet,
    });
    expect(r.httpStatus).toBe(503);
    expect(JSON.stringify(r.body)).not.toContain("SERVICE_ROLE");
  });

  it("responde 503 si la base no contesta a tiempo", async () => {
    const r = await checkHealth({
      pingDatabase: () => new Promise(() => {}),
      timeoutMs: 20,
      now,
      log: quiet,
    });
    expect(r.httpStatus).toBe(503);
    expect(r.body.checks.database).toBe("error");
  });
});
