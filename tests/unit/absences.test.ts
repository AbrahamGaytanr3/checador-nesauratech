import { describe, expect, it } from "vitest";
import {
  decideAbsenceSchema,
  holidaySchema,
  registerAbsenceSchema,
  requestAbsenceSchema,
} from "@/lib/validation/absences";

const id = "11111111-1111-4111-8111-111111111111";

describe("requestAbsenceSchema", () => {
  const ok = { type: "vacation", startDate: "2026-12-10", endDate: "2026-12-14", reason: "Vacaciones de invierno" };
  it("acepta una solicitud válida", () => expect(requestAbsenceSchema.safeParse(ok).success).toBe(true));
  it("el colaborador no puede pedir una falta injustificada", () => {
    expect(requestAbsenceSchema.safeParse({ ...ok, type: "unjustified_absence" }).success).toBe(false);
  });
  it("rechaza fechas invertidas, rangos de más de 121 días y motivos cortos", () => {
    expect(requestAbsenceSchema.safeParse({ ...ok, endDate: "2026-12-09" }).success).toBe(false);
    expect(requestAbsenceSchema.safeParse({ ...ok, endDate: "2027-06-30" }).success).toBe(false);
    expect(requestAbsenceSchema.safeParse({ ...ok, reason: "abc" }).success).toBe(false);
  });
  it("acepta un solo día", () => {
    expect(requestAbsenceSchema.safeParse({ ...ok, endDate: ok.startDate }).success).toBe(true);
  });
});

describe("registerAbsenceSchema", () => {
  it("la gestión sí puede registrar una falta injustificada", () => {
    const r = registerAbsenceSchema.safeParse({
      employeeId: id, type: "unjustified_absence", startDate: "2026-12-01", endDate: "2026-12-01", reason: "No se presentó",
    });
    expect(r.success).toBe(true);
  });
  it("exige un colaborador válido", () => {
    expect(registerAbsenceSchema.safeParse({
      employeeId: "x", type: "vacation", startDate: "2026-12-01", endDate: "2026-12-01", reason: "Vacaciones",
    }).success).toBe(false);
  });
});

describe("decideAbsenceSchema", () => {
  it("aprobar no exige nota; rechazar sí (mínimo 5)", () => {
    expect(decideAbsenceSchema.safeParse({ absenceId: id, approve: "true" }).success).toBe(true);
    expect(decideAbsenceSchema.safeParse({ absenceId: id, approve: "false" }).success).toBe(false);
    expect(decideAbsenceSchema.safeParse({ absenceId: id, approve: "false", note: "Falta personal" }).success).toBe(true);
  });
});

describe("holidaySchema", () => {
  it("sucursal vacía = toda la empresa", () => {
    const r = holidaySchema.parse({ branchId: "", date: "2026-12-12", name: "Día de la Virgen" });
    expect(r.branchId).toBeNull();
  });
  it("valida el nombre", () => {
    expect(holidaySchema.safeParse({ branchId: id, date: "2026-12-12", name: "ab" }).success).toBe(false);
  });
});
