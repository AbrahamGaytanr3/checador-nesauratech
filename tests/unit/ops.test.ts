import { describe, expect, it } from "vitest";
import { auditChanges } from "@/lib/ops/audit";
import { parseDailyRows, summarize, type DailyRow } from "@/lib/ops/daily";
import { opsErrorMessage } from "@/lib/ops/errors";
import { localDateTimeToUtc, toLocalInputValue } from "@/lib/ops/time";
import {
  assignmentSchema,
  auditFiltersSchema,
  crossesMidnight,
  daysLabel,
  incidentFiltersSchema,
  manualEventSchema,
  resolveIncidentSchema,
  scheduleSchema,
  shiftMinutes,
  voidEventSchema,
} from "@/lib/validation/ops";

const UUID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

describe("horarios", () => {
  const base = { name: "Matutino", branchId: "", startTime: "09:00", endTime: "18:00", breakMinutes: "60", toleranceMinutes: "10", days: ["5", "1", "1", "3"] };
  it("valida, deduplica y ordena días; sucursal vacía = todas", () => {
    const r = scheduleSchema.parse(base);
    expect(r.days).toEqual([1, 3, 5]);
    expect(r.branchId).toBeNull();
    expect(r.breakMinutes).toBe(60);
  });
  it("rechaza entrada = salida, sin días y formato de hora", () => {
    expect(scheduleSchema.safeParse({ ...base, endTime: "09:00" }).success).toBe(false);
    expect(scheduleSchema.safeParse({ ...base, days: [] }).success).toBe(false);
    expect(scheduleSchema.safeParse({ ...base, startTime: "9:00" }).success).toBe(false);
    expect(scheduleSchema.safeParse({ ...base, toleranceMinutes: "200" }).success).toBe(false);
  });
  it("turno nocturno cruza medianoche y su duración considera el día siguiente", () => {
    expect(crossesMidnight("22:00", "06:00")).toBe(true);
    expect(crossesMidnight("09:00", "18:00")).toBe(false);
    expect(shiftMinutes("22:00", "06:00")).toBe(480);
    expect(daysLabel([1, 2, 3, 4, 5])).toBe("Lunes a viernes");
    expect(daysLabel([6, 7])).toBe("Sáb, Dom");
  });
  it("asignación: el fin no puede ser antes del inicio", () => {
    const a = { employeeId: UUID, scheduleId: UUID, effectiveFrom: "2026-12-01" };
    expect(assignmentSchema.parse({ ...a, effectiveTo: "" }).effectiveTo).toBeNull();
    expect(assignmentSchema.safeParse({ ...a, effectiveTo: "2026-11-30" }).success).toBe(false);
  });
});

describe("correcciones e incidencias", () => {
  it("motivo mínimo de 10 caracteres", () => {
    expect(voidEventSchema.safeParse({ eventId: UUID, reason: "corto" }).success).toBe(false);
    expect(voidEventSchema.safeParse({ eventId: UUID, reason: "  duplicado por error  " }).success).toBe(true);
    const manual = { employeeId: UUID, eventType: "check_out", localDateTime: "2026-11-29T18:05", reason: "Olvidó checar salida" };
    expect(manualEventSchema.safeParse(manual).success).toBe(true);
    expect(manualEventSchema.safeParse({ ...manual, eventType: "otro" }).success).toBe(false);
  });
  it("nota mínima de 5 caracteres y solo resolver/descartar", () => {
    expect(resolveIncidentSchema.safeParse({ id: UUID, status: "resolved", note: "ok" }).success).toBe(false);
    expect(resolveIncidentSchema.safeParse({ id: UUID, status: "open", note: "Justificado" }).success).toBe(false);
    expect(resolveIncidentSchema.safeParse({ id: UUID, status: "dismissed", note: "No procede" }).success).toBe(true);
  });
  it("filtros inválidos se ignoran en lugar de romper la página", () => {
    expect(incidentFiltersSchema.parse({ tipo: "x", estado: "open", sucursal: "no-uuid", desde: "2026-11-01" })).toEqual({
      tipo: undefined,
      estado: "open",
      sucursal: undefined,
      desde: "2026-11-01",
      hasta: undefined,
    });
    expect(auditFiltersSchema.parse({ pagina: "3", entidad: ["incidents", "x"] })).toMatchObject({ pagina: 3, entidad: "incidents" });
  });
  it("mapea errores de la base de datos a mensajes en español", () => {
    expect(opsErrorMessage({ code: "23P01", message: "conflicting key" })).toMatch(/se encima/);
    expect(opsErrorMessage({ code: "23514", message: "schedule_other_branch" })).toMatch(/otra sucursal/);
    expect(opsErrorMessage({ code: "22023", message: "reason_required" })).toMatch(/10 caracteres/);
    expect(opsErrorMessage({ code: "42501", message: "forbidden" })).toMatch(/permiso/);
    expect(opsErrorMessage({ code: "22023", message: "invalid_manual_event" })).toMatch(/futuro/);
    expect(opsErrorMessage({ code: "22023", message: "already_closed" })).toMatch(/cerrada/);
  });
});

describe("hora local de la sucursal (RN-05)", () => {
  it("convierte la hora local a UTC y de regreso", () => {
    // México centro: UTC-6 sin horario de verano.
    expect(localDateTimeToUtc("2026-11-29T22:20", "America/Mexico_City").toISOString()).toBe("2026-11-30T04:20:00.000Z");
    expect(localDateTimeToUtc("2026-11-29T08:00", "America/Tijuana").toISOString()).toBe("2026-11-29T16:00:00.000Z");
    expect(toLocalInputValue(new Date("2026-11-30T04:20:00Z"), "America/Mexico_City")).toBe("2026-11-29T22:20");
  });
  it("respeta el horario de verano donde aplica", () => {
    expect(localDateTimeToUtc("2026-07-01T08:00", "America/Tijuana").toISOString()).toBe("2026-07-01T15:00:00.000Z");
  });
});

function row(over: Partial<DailyRow>): DailyRow {
  return {
    employee_id: UUID, employee_code: "1", full_name: "A", branch_id: UUID, branch_name: "Centro", timezone: "America/Mexico_City",
    schedule_id: null, schedule_name: null, start_time: null, end_time: null, crosses_midnight: null, tolerance_minutes: null,
    expected_start: null, check_in_id: null, check_in_at: null, check_in_method: null, last_event_type: null, last_event_at: null,
    check_out_at: null, state: "not_started", late_minutes: null, is_late: false, open_incidents: 0, off_schedule: false, ...over,
  };
}

describe("indicadores del panel", () => {
  it("cuenta presentes, descanso, retardos y sin registro (solo con horario)", () => {
    const rows = [
      row({ check_in_id: UUID, state: "working", is_late: true, late_minutes: 12, schedule_id: UUID }),
      row({ check_in_id: UUID, state: "on_break", schedule_id: UUID }),
      row({ check_in_id: UUID, state: "finished" }),
      row({ schedule_id: UUID }),
      row({}),
    ];
    expect(summarize(rows)).toEqual({ active: 5, present: 3, onBreak: 1, late: 1, missing: 1 });
  });
  it("quien está de festivo o ausencia aprobada no cuenta como sin registro", () => {
    const covered = row({ employee_id: "e-1", schedule_id: UUID });
    const open = row({ employee_id: "e-2", schedule_id: UUID });
    expect(summarize([covered, open], new Set(["e-1"])).missing).toBe(1);
    expect(summarize([covered, open]).missing).toBe(2);
  });
  it("valida la respuesta de fn_daily_attendance", () => {
    expect(parseDailyRows([row({})])).toHaveLength(1);
    expect(parseDailyRows(null)).toEqual([]);
    expect(() => parseDailyRows([{ employee_id: 1 }])).toThrow(/inesperada/);
  });
});

describe("auditoría legible", () => {
  it("muestra solo campos cambiados, traducidos y sin campos técnicos", () => {
    const changes = auditChanges(
      { id: "x", status: "accepted", void_reason: null, updated_at: "a", latitude: 20.1 },
      { id: "x", status: "voided", void_reason: "Duplicado por error", updated_at: "b", latitude: 20.1 },
    );
    expect(changes).toEqual([
      { field: "status", label: "Estado", before: "Aceptado", after: "Anulado" },
      { field: "void_reason", label: "Motivo de anulación", before: "—", after: "Duplicado por error" },
    ]);
  });
  it("en altas muestra los valores iniciales", () => {
    const c = auditChanges(null, { name: "Nocturno", days_of_week: [1, 2], active: true, company_id: "z" });
    expect(c.map((x) => `${x.label}: ${x.after}`)).toEqual(["Activo: Sí", "Días: 1, 2", "Nombre: Nocturno"]);
  });
});

describe("fn_daily_attendance: entradas fuera de horario", () => {
  it("acepta off_schedule y rechaza filas sin ese campo", () => {
    const base = {
      employee_id: "e", employee_code: "1", full_name: "A", branch_id: "b", branch_name: "S",
      timezone: "America/Mexico_City", schedule_id: null, schedule_name: null, start_time: null,
      end_time: null, crosses_midnight: null, tolerance_minutes: null, expected_start: null,
      check_in_id: null, check_in_at: null, check_in_method: null, last_event_type: null,
      last_event_at: null, check_out_at: null, state: "not_started", late_minutes: null,
      is_late: false, open_incidents: 0,
    };
    expect(parseDailyRows([{ ...base, off_schedule: true }])[0]?.off_schedule).toBe(true);
    expect(() => parseDailyRows([base])).toThrow();
  });
});
