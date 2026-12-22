import { describe, expect, it } from "vitest";
import { jornadaErrorMessage } from "@/lib/jornada/errors";
import { alternativeSchema, decideCorrectionSchema, requestCorrectionSchema } from "@/lib/validation/jornada";

const id = "5b9c3a52-6b1c-4c0e-9a55-0d3a0b2d9e11";

describe("requestCorrectionSchema", () => {
  const base = { workDate: "2026-12-20", reason: "Olvidé registrar mi salida ayer" };
  it("aclaración no necesita registro", () => {
    expect(requestCorrectionSchema.safeParse({ ...base, kind: "clarify", eventId: "", eventType: "", time: "" }).success).toBe(true);
  });
  it("anular exige elegir el registro", () => {
    const r = requestCorrectionSchema.safeParse({ ...base, kind: "void", eventId: "" });
    expect(r.success).toBe(false);
    expect(requestCorrectionSchema.safeParse({ ...base, kind: "void", eventId: id }).success).toBe(true);
  });
  it("agregar exige tipo y hora", () => {
    expect(requestCorrectionSchema.safeParse({ ...base, kind: "add" }).success).toBe(false);
    expect(requestCorrectionSchema.safeParse({ ...base, kind: "add", eventType: "check_out", time: "18:05" }).success).toBe(true);
    expect(requestCorrectionSchema.safeParse({ ...base, kind: "add", eventType: "check_out", time: "25:00" }).success).toBe(false);
  });
  it("el motivo debe tener al menos 10 caracteres", () => {
    expect(requestCorrectionSchema.safeParse({ ...base, reason: "corto", kind: "clarify" }).success).toBe(false);
  });
});

describe("decideCorrectionSchema", () => {
  it("aprobar no requiere nota; rechazar sí (mín. 10)", () => {
    expect(decideCorrectionSchema.safeParse({ requestId: id, approve: "1", note: "" }).success).toBe(true);
    expect(decideCorrectionSchema.safeParse({ requestId: id, approve: "0", note: "no" }).success).toBe(false);
    expect(decideCorrectionSchema.safeParse({ requestId: id, approve: "0", note: "No procede: sí registraste salida" }).success).toBe(true);
  });
});

describe("alternativeSchema", () => {
  const ok = { employeeId: id, eventType: "check_in", localDateTime: "2026-12-21T08:02", altReason: "no_power", note: "Se fue la luz en la sucursal" };
  it("acepta un registro completo", () => {
    expect(alternativeSchema.safeParse(ok).success).toBe(true);
  });
  it("rechaza motivo desconocido y nota corta", () => {
    expect(alternativeSchema.safeParse({ ...ok, altReason: "otro" }).success).toBe(false);
    expect(alternativeSchema.safeParse({ ...ok, note: "luz" }).success).toBe(false);
  });
});

describe("jornadaErrorMessage", () => {
  it("usa la pista del servidor cuando existe", () => {
    expect(jornadaErrorMessage({ message: "outside_correction_window", hint: "Solo puedes pedir correcciones de los últimos 15 días." })).toContain("15 días");
  });
  it("traduce códigos conocidos", () => {
    expect(jornadaErrorMessage({ message: "request_already_pending" })).toContain("pendiente");
    expect(jornadaErrorMessage({ message: "already_decided" })).toContain("resuelta");
    expect(jornadaErrorMessage({ message: "x", code: "42501" })).toContain("permiso");
  });
  it("no expone mensajes técnicos desconocidos", () => {
    expect(jornadaErrorMessage({ message: "relation foo does not exist" })).not.toContain("relation");
  });
});
