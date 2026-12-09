import { describe, expect, it } from "vitest";
import { exportParamsSchema, reportFiltersSchema, resolveRange } from "@/lib/reports/filters";
import { absencesTable, dailyTable, formatMinutes, summaryTable, toCsv, type ShiftRow } from "@/lib/reports/tables";

describe("resolveRange", () => {
  // 2026-12-02 es miércoles
  const today = "2026-12-02";
  it("hoy, semana, quincena y mes", () => {
    expect(resolveRange({ periodo: "hoy" }, today).range).toEqual({ from: today, to: today });
    expect(resolveRange({ periodo: "semana" }, today).range).toEqual({ from: "2026-11-30", to: "2026-12-06" });
    expect(resolveRange({ periodo: "quincena" }, today).range).toEqual({ from: "2026-12-01", to: "2026-12-15" });
    expect(resolveRange({ periodo: "quincena" }, "2026-02-20").range).toEqual({ from: "2026-02-16", to: "2026-02-28" });
    expect(resolveRange({ periodo: "mes" }, today).range).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });
  it("sin periodo usa la semana", () => {
    expect(resolveRange({}, today).range?.from).toBe("2026-11-30");
  });
  it("rango: valida fechas, orden y máximo de 92 días", () => {
    expect(resolveRange({ periodo: "rango", desde: "2026-12-01", hasta: "2026-12-10" }, today).range).toEqual({
      from: "2026-12-01",
      to: "2026-12-10",
    });
    expect(resolveRange({ periodo: "rango", desde: "2026-12-01" }, today).error).toBeDefined();
    expect(resolveRange({ periodo: "rango", desde: "2026-02-30", hasta: "2026-03-02" }, today).error).toBeDefined();
    expect(resolveRange({ periodo: "rango", desde: "2026-12-10", hasta: "2026-12-01" }, today).error).toBeDefined();
    expect(resolveRange({ periodo: "rango", desde: "2026-01-01", hasta: "2026-12-01" }, today).error).toBeDefined();
    expect(resolveRange({ periodo: "rango", desde: "2026-01-01", hasta: "2026-04-03" }, today).range).toBeDefined();
  });
});

describe("filtros", () => {
  it("la pantalla ignora valores inválidos y la API los rechaza", () => {
    expect(reportFiltersSchema.parse({ periodo: "ayer", sucursal: "no-uuid" })).toMatchObject({
      periodo: undefined,
      sucursal: undefined,
    });
    expect(exportParamsSchema.safeParse({ periodo: "ayer" }).success).toBe(false);
    expect(exportParamsSchema.safeParse({ sucursal: "no-uuid" }).success).toBe(false);
    expect(exportParamsSchema.safeParse({ extra: "1" }).success).toBe(false);
    expect(exportParamsSchema.safeParse({ formato: "csv", periodo: "mes", tipo: "" }).success).toBe(true);
  });
});

describe("tablas", () => {
  it("formatMinutes", () => {
    expect(formatMinutes(455)).toBe("7:35");
    expect(formatMinutes(0)).toBe("0:00");
    expect(formatMinutes(null)).toBe("—");
  });

  const base: ShiftRow = {
    employee_code: "G-002",
    full_name: "Beto Nocturno",
    branch_name: "G1",
    timezone: "America/Mexico_City",
    work_date: "2026-11-20",
    check_in_at: "2026-11-21T04:05:00Z", // 22:05 del 20
    break_start_at: "2026-11-21T08:00:00Z", // 02:00 del 21
    break_end_at: "2026-11-21T08:20:00Z",
    check_out_at: "2026-11-21T12:00:00Z", // 06:00 del 21
    break_minutes: 20,
    worked_minutes: 455,
    late_minutes: 5,
    is_late: false,
    state: "complete",
    method: "gps",
    corrections: 0,
    special_day: null,
    special_label: null,
    off_schedule: false,
  };

  it("turno nocturno: la jornada es del día de la entrada y marca las horas del día siguiente", () => {
    const row = dailyTable([base]).rows[0]!;
    expect(row[0]).toBe("20/11/2026");
    expect(row[4]).toBe("22:05");
    expect(row[5]).toContain("(+1 día)");
    expect(row[7]).toBe("06:00 (+1 día)");
    expect(row[9]).toBe("7:35");
    expect(row[10]).toBe("0"); // dentro de tolerancia no es retardo
    expect(row[11]).toBe("Completa");
  });

  it("jornada incompleta y retardo", () => {
    const row = dailyTable([{ ...base, check_out_at: null, worked_minutes: null, is_late: true, late_minutes: 25, state: "incomplete" }]).rows[0]!;
    expect(row[7]).toBe("—");
    expect(row[9]).toBe("—");
    expect(row[10]).toBe("25");
    expect(row[11]).toBe("Incompleta");
  });

  it("CSV: BOM, comillas y protección contra fórmulas", () => {
    const csv = toCsv(
      { name: "x", columns: [{ header: "A", width: 5 }, { header: "B", width: 5 }], rows: [['=HYPERLINK("x")', "a,b"], ["-1+1", 'di "hola"']] },
      [["Filtros"]],
    );
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain(`"a,b"`);
    expect(csv).toContain("'-1+1");
    expect(csv).toContain(`"di ""hola"""`);
  });
});

describe("ausencias y festivos en reportes", () => {
  const shift: ShiftRow = {
    employee_code: "N-001", full_name: "Colab Uno", branch_name: "A1", timezone: "America/Mexico_City",
    work_date: "2026-12-25", check_in_at: "2026-12-25T14:00:00Z", break_start_at: null, break_end_at: null,
    check_out_at: "2026-12-25T22:00:00Z", break_minutes: 0, worked_minutes: 480, late_minutes: 0, is_late: false,
    state: "complete", method: "gps", corrections: 0, special_day: "holiday", special_label: "Navidad", off_schedule: false,
  };

  it("el diario marca el trabajo en día especial y deja vacío el día normal", () => {
    const t = dailyTable([shift, { ...shift, special_day: null, special_label: null }]);
    const idx = t.columns.findIndex((c) => c.header === "Día especial");
    expect(t.rows[0]![idx]).toBe("Trabajó en festivo (Navidad)");
    expect(t.rows[1]![idx]).toBe("");
    expect(dailyTable([{ ...shift, special_day: "vacation", special_label: "" }]).rows[0]![idx]).toBe("Trabajó en vacación");
  });

  it("el resumen incluye los días por tipo de ausencia", () => {
    const t = summaryTable([{
      employee_code: "N-001", full_name: "Colab Uno", branch_name: "A1", days_worked: 2, late_count: 0,
      late_minutes_total: 0, incomplete_count: 0, worked_minutes: 720, vacation_days: 2, paid_leave_days: 1,
      unpaid_leave_days: 0, medical_leave_days: 3, unjustified_days: 1, holiday_days: 1, worked_special_days: 1,
    }]);
    expect(t.rows[0]!.length).toBe(t.columns.length);
    expect(t.rows[0]!.slice(-7)).toEqual(["2", "1", "0", "3", "1", "1", "1"]);
  });

  it("la hoja de ausencias traduce los tipos y marca si trabajó", () => {
    const t = absencesTable([
      { employee_code: "N-001", full_name: "Colab Uno", branch_name: "A1", day: "2026-12-24", kind: "medical_leave", label: "IMSS", worked: false },
      { employee_code: "N-001", full_name: "Colab Uno", branch_name: "A1", day: "2026-12-25", kind: "holiday", label: "Navidad", worked: true },
    ]);
    expect(t.rows[0]).toEqual(["24/12/2026", "Colab Uno", "N-001", "A1", "Incapacidad", "IMSS", "No"]);
    expect(t.rows[1]![4]).toBe("Festivo");
    expect(t.rows[1]![6]).toBe("Sí");
  });
});

describe("columna Fuera de horario", () => {
  const base = {
    employee_code: "E1", full_name: "Ana", branch_name: "S1", timezone: "America/Mexico_City",
    work_date: "2026-12-07", check_in_at: "2026-12-07T19:54:00Z", break_start_at: null, break_end_at: null,
    check_out_at: null, break_minutes: 0, worked_minutes: null, late_minutes: null, is_late: false,
    state: "incomplete", method: "gps", corrections: 0, special_day: null, special_label: null,
  };
  it("marca «Sí» solo cuando la entrada fue fuera de horario", () => {
    const t = dailyTable([{ ...base, off_schedule: true }, { ...base, off_schedule: false }]);
    const idx = t.columns.findIndex((c) => c.header === "Fuera de horario");
    expect(idx).toBeGreaterThan(-1);
    expect(t.rows[0]![idx]).toBe("Sí");
    expect(t.rows[1]![idx]).toBe("");
  });
});
