import { describe, expect, it, vi } from "vitest";
import { startAttempt, attemptIsSettled } from "@/lib/attendance/attempt";
import { addDays, formatTime, localDateKey, startOfLocalDay, startOfWeek } from "@/lib/attendance/format";
import { handleRegister } from "@/lib/attendance/handler";
import { historyRange, historyFiltersSchema } from "@/lib/attendance/history";
import { httpStatusFor, registerRequestSchema } from "@/lib/attendance/request";
import { rejectionCodeSchema } from "@/lib/attendance/schemas";
import { NETWORK_ERROR_MESSAGE, submitAttendance } from "@/lib/attendance/submit";

const KEY = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const EVENT_ID = "9b2c1a3e-1d1f-4b7a-9e0e-7c6b5a4d3e2f";
const accepted = {
  ok: true,
  code: "accepted",
  event_id: EVENT_ID,
  event_type: "check_in",
  server_timestamp: "2026-11-29T14:02:11.123Z",
  timezone: "America/Mexico_City",
  method: "gps",
  message: "Entrada registrada.",
};

function fakeSession({ sub = "user-1", rpcResult = { data: accepted as unknown, error: null as unknown } } = {}) {
  const rpc = vi.fn(async () => rpcResult);
  return {
    rpc,
    session: {
      auth: { getClaims: vi.fn(async () => ({ data: sub ? { claims: { sub } } : null, error: null })) },
      rpc,
    } as never,
  };
}
const allow = () => ({ allowed: true, remaining: 5, retryAfterMs: 0 });
const body = { eventType: "check_in", idempotencyKey: KEY, latitude: 21.123456, longitude: -101.68, accuracyM: 12 };

describe("handleRegister (POST /api/attendance)", () => {
  it("llama fn_register_attendance con la sesión del usuario y devuelve 200", async () => {
    const { session, rpc } = fakeSession();
    const r = await handleRegister({ session, rateLimit: allow }, body);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, code: "accepted" });
    expect(rpc).toHaveBeenCalledWith("fn_register_attendance", {
      p_event_type: "check_in",
      p_idempotency_key: KEY,
      p_latitude: 21.123456,
      p_longitude: -101.68,
      p_accuracy_m: 12,
    });
  });

  it("no envía coordenadas que no llegaron (el servidor decide si eran obligatorias)", async () => {
    const { session, rpc } = fakeSession();
    await handleRegister({ session, rateLimit: allow }, { eventType: "check_out", idempotencyKey: KEY });
    expect(rpc).toHaveBeenCalledWith("fn_register_attendance", { p_event_type: "check_out", p_idempotency_key: KEY });
  });

  it.each([
    [{ ...body, idempotencyKey: "no-uuid" }],
    [{ ...body, eventType: "lunch" }],
    [{ ...body, latitude: 120 }],
    [{ ...body, qrToken: "abc" }],
  ])("rechaza cuerpo inválido %# con 400 sin llamar a la BD", async (bad) => {
    const { session, rpc } = fakeSession();
    const r = await handleRegister({ session, rateLimit: allow }, bad);
    expect(r.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sin sesión responde 401", async () => {
    const { session, rpc } = fakeSession({ sub: "" });
    const r = await handleRegister({ session, rateLimit: allow }, body);
    expect(r.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("aplica el límite por usuario (429)", async () => {
    const { session, rpc } = fakeSession();
    const keys: string[] = [];
    const r = await handleRegister(
      { session, rateLimit: (k) => (keys.push(k), { allowed: false, remaining: 0, retryAfterMs: 30_000 }) },
      body,
    );
    expect(keys).toEqual(["user-1"]);
    expect(r.status).toBe(429);
    expect(r.body.message).toMatch(/30 s/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("propaga el rechazo del servidor con su message y el código HTTP", async () => {
    const { session } = fakeSession({
      rpcResult: { data: { ok: false, code: "outside_geofence", message: "Estás a 350 m de la sucursal." }, error: null },
    });
    const r = await handleRegister({ session, rateLimit: allow }, body);
    expect(r.status).toBe(422);
    expect(r.body).toEqual({ ok: false, code: "outside_geofence", message: "Estás a 350 m de la sucursal." });
  });

  it("error de BD → 503 y respuesta malformada → 502 (nunca éxito)", async () => {
    const a = fakeSession({ rpcResult: { data: null, error: { message: "boom" } } });
    expect((await handleRegister({ session: a.session, rateLimit: allow }, body)).status).toBe(503);
    const b = fakeSession({ rpcResult: { data: { ok: true, code: "accepted" }, error: null } });
    const r = await handleRegister({ session: b.session, rateLimit: allow }, body);
    expect(r.status).toBe(502);
    expect(r.body.ok).toBe(false);
  });
});

describe("httpStatusFor", () => {
  it("cubre todos los códigos de rechazo", () => {
    for (const code of rejectionCodeSchema.options) {
      expect(httpStatusFor(code)).toBeGreaterThanOrEqual(400);
    }
    expect(httpStatusFor("replayed")).toBe(200);
    expect(httpStatusFor("invalid_sequence")).toBe(409);
    expect(httpStatusFor("gps_low_accuracy")).toBe(422);
  });
  it("el esquema de solicitud acepta un token QR de 64 hex", () => {
    expect(registerRequestSchema.safeParse({ ...body, qrToken: "a".repeat(64) }).success).toBe(true);
  });
});

describe("llave de idempotencia", () => {
  it("se genera al iniciar y se reutiliza en el reintento del mismo movimiento", () => {
    const newKey = vi.fn().mockReturnValueOnce("k1").mockReturnValueOnce("k2");
    const a = startAttempt(null, "check_in", newKey);
    expect(a.idempotencyKey).toBe("k1");
    expect(startAttempt(a, "check_in", newKey)).toBe(a);
    expect(startAttempt(a, "check_out", newKey).idempotencyKey).toBe("k2");
    expect(newKey).toHaveBeenCalledTimes(2);
  });
  it("usa crypto.randomUUID por omisión", () => {
    expect(startAttempt(null, "check_in").idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
  });
  it("solo un error de red deja el intento abierto", () => {
    expect(attemptIsSettled("network_error")).toBe(false);
    expect(attemptIsSettled("ok")).toBe(true);
    expect(attemptIsSettled("rejected")).toBe(true);
  });
});

describe("submitAttendance (cliente)", () => {
  const res = (status: number, json: unknown) =>
    ({ status, json: async () => json }) as unknown as Response;

  it("ok solo con respuesta aceptada válida", async () => {
    const r = await submitAttendance({ eventType: "check_in", idempotencyKey: KEY }, { fetchFn: async () => res(200, accepted) });
    expect(r.kind).toBe("ok");
  });
  it("rechazo del servidor conserva el message", async () => {
    const r = await submitAttendance(
      { eventType: "check_in", idempotencyKey: KEY },
      { fetchFn: async () => res(409, { ok: false, code: "invalid_sequence", message: "Ya tienes una entrada abierta." }) },
    );
    expect(r).toEqual({ kind: "rejected", code: "invalid_sequence", message: "Ya tienes una entrada abierta." });
  });
  it("sin conexión, 5xx o 429 se pueden reintentar", async () => {
    const offline = await submitAttendance({ eventType: "check_in", idempotencyKey: KEY }, {
      fetchFn: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    expect(offline).toEqual({ kind: "network_error", message: NETWORK_ERROR_MESSAGE });
    const s503 = await submitAttendance({ eventType: "check_in", idempotencyKey: KEY }, {
      fetchFn: async () => res(503, { ok: false, code: "server_error", message: "x" }),
    });
    expect(s503.kind).toBe("network_error");
    const s429 = await submitAttendance({ eventType: "check_in", idempotencyKey: KEY }, {
      fetchFn: async () => res(429, { ok: false, code: "rate_limited", message: "Espera" }),
    });
    expect(s429).toEqual({ kind: "network_error", message: "Espera" });
  });
  it("un 200 con cuerpo inesperado NO cuenta como registrado", async () => {
    const r = await submitAttendance({ eventType: "check_in", idempotencyKey: KEY }, {
      fetchFn: async () => res(200, { ok: true }),
    });
    expect(r.kind).toBe("network_error");
  });
  it("tiempo agotado se trata como error de red", async () => {
    const r = await submitAttendance({ eventType: "check_in", idempotencyKey: KEY }, {
      timeoutMs: 10,
      fetchFn: (_u, init) =>
        new Promise((_res, rej) => init?.signal?.addEventListener("abort", () => rej(new DOMException("abort", "AbortError")))),
    });
    expect(r.kind).toBe("network_error");
  });
});

describe("fechas en la zona de la sucursal", () => {
  it("formatea la hora oficial en la zona dada", () => {
    expect(formatTime("2026-11-29T14:02:11Z", "America/Mexico_City")).toBe("08:02");
    expect(formatTime("2026-11-29T14:02:11Z", "America/Tijuana")).toBe("06:02");
  });
  it("calcula el día local y su medianoche", () => {
    expect(localDateKey("2026-11-30T05:30:00Z", "America/Mexico_City")).toBe("2026-11-29");
    expect(startOfLocalDay("2026-11-29", "America/Mexico_City").toISOString()).toBe("2026-11-29T06:00:00.000Z");
    expect(startOfLocalDay("2026-07-01", "America/Tijuana").toISOString()).toBe("2026-07-01T07:00:00.000Z");
  });
  it("semana inicia en lunes y suma días entre meses", () => {
    expect(startOfWeek("2026-11-29")).toBe("2026-11-23"); // domingo → lunes anterior
    expect(startOfWeek("2026-11-23")).toBe("2026-11-23");
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
  });
  it("historyRange: semana, mes, rango invertido y rango demasiado largo", () => {
    const tz = "America/Mexico_City";
    const week = historyRange(historyFiltersSchema.parse({}), "2026-11-26", tz);
    expect([week.fromKey, week.toKey]).toEqual(["2026-11-23", "2026-11-26"]);
    expect(week.to.toISOString()).toBe("2026-11-27T06:00:00.000Z");
    const month = historyRange(historyFiltersSchema.parse({ periodo: "mes" }), "2026-11-26", tz);
    expect(month.fromKey).toBe("2026-11-01");
    const inv = historyRange(historyFiltersSchema.parse({ periodo: "rango", desde: "2026-11-20", hasta: "2026-11-10" }), "2026-11-26", tz);
    expect([inv.fromKey, inv.toKey]).toEqual(["2026-11-10", "2026-11-20"]);
    const long = historyRange(historyFiltersSchema.parse({ periodo: "rango", desde: "2026-01-01", hasta: "2026-12-31" }), "2026-11-26", tz);
    expect(long.error).toMatch(/92/);
    const missing = historyRange(historyFiltersSchema.parse({ periodo: "rango" }), "2026-11-26", tz);
    expect(missing.error).toBeDefined();
  });
});
