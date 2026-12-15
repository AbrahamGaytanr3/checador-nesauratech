/** Tablas de los reportes en texto ya formateado (pantalla, Excel y CSV usan lo mismo). Sin acceso a datos. */
import { formatTime, localDateKey } from "@/lib/attendance/format";
import { SPECIAL_DAY_LABELS } from "@/lib/validation/absences";
import { INCIDENT_STATUS_LABELS, INCIDENT_TYPE_LABELS, type IncidentType } from "@/lib/validation/ops";

export type ReportColumn = { header: string; width: number; align?: "left" | "right" };
export type ReportTable = {
  name: string;
  columns: ReportColumn[];
  rows: string[][];
};

export type ShiftRow = {
  employee_code: string;
  full_name: string;
  branch_name: string;
  timezone: string;
  work_date: string;
  check_in_at: string;
  break_start_at: string | null;
  break_end_at: string | null;
  check_out_at: string | null;
  break_minutes: number;
  worked_minutes: number | null;
  late_minutes: number | null;
  is_late: boolean;
  state: string;
  method: string;
  corrections: number;
  special_day: string | null;
  special_label: string | null;
  off_schedule: boolean;
  /** Comisión vigente cuando se registró la entrada de la jornada (null = jornada normal). */
  commission_id: string | null;
  commission_destination: string | null;
};

export type SummaryRow = {
  employee_code: string;
  full_name: string;
  branch_name: string;
  days_worked: number;
  late_count: number;
  late_minutes_total: number;
  incomplete_count: number;
  worked_minutes: number;
  vacation_days: number;
  paid_leave_days: number;
  unpaid_leave_days: number;
  medical_leave_days: number;
  unjustified_days: number;
  holiday_days: number;
  worked_special_days: number;
  /** Días de la jornada con entrada registrada en comisión. */
  commission_days: number;
};

export type AbsenceRow = {
  employee_code: string;
  full_name: string;
  branch_name: string;
  day: string;
  kind: string;
  label: string;
  worked: boolean;
};

export type IncidentRow = {
  incident_date: string;
  full_name: string;
  branch_name: string;
  type: string;
  status: keyof typeof INCIDENT_STATUS_LABELS;
  detail: string | null;
  resolution_note: string | null;
};

const METHOD_LABELS: Record<string, string> = { gps: "GPS", qr: "QR", gps_qr: "GPS + QR", manual: "Manual" };

/** "AAAA-MM-DD" → "DD/MM/AAAA" */
export function formatDateKey(key: string): string {
  const [y, m, d] = key.split("-");
  return `${d}/${m}/${y}`;
}

/** 455 → "7:35" */
export function formatMinutes(total: number | null): string {
  if (total === null) return "—";
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Hora local; si cae en otro día que la jornada (turno nocturno) se marca con "+1". */
function eventTime(iso: string | null, tz: string, workDate: string): string {
  if (!iso) return "—";
  const t = formatTime(iso, tz);
  return localDateKey(iso, tz) === workDate ? t : `${t} (+1 día)`;
}

/** "Trabajó en vacación" / "Trabajó en festivo (Navidad)". Vacío si fue un día normal. */
function specialDayText(kind: string | null, label: string | null): string {
  if (!kind) return "";
  const name = (SPECIAL_DAY_LABELS[kind] ?? kind).toLowerCase();
  return `Trabajó en ${name}${label ? ` (${label})` : ""}`;
}

/** «Comisión: Obra Tijuana». Vacío si fue una jornada normal; si no se puede leer el destino, solo «Comisión». */
export function commissionText(id: string | null, destination: string | null): string {
  if (!id) return "";
  return destination ? `Comisión: ${destination}` : "Comisión";
}

export function dailyTable(rows: ShiftRow[]): ReportTable {
  return {
    name: "Asistencia diaria",
    columns: [
      { header: "Fecha", width: 12 },
      { header: "Colaborador", width: 28 },
      { header: "Código", width: 11 },
      { header: "Sucursal", width: 18 },
      { header: "Entrada", width: 10 },
      { header: "Inicio descanso", width: 15 },
      { header: "Fin descanso", width: 15 },
      { header: "Salida", width: 14 },
      { header: "Descanso (min)", width: 15, align: "right" },
      { header: "Horas trabajadas", width: 17, align: "right" },
      { header: "Retardo (min)", width: 14, align: "right" },
      { header: "Estado", width: 12 },
      { header: "Método", width: 11 },
      { header: "Correcciones", width: 13, align: "right" },
      { header: "Día especial", width: 34 },
      { header: "Fuera de horario", width: 17 },
      { header: "En comisión", width: 30 },
    ],
    rows: rows.map((r) => [
      formatDateKey(r.work_date),
      r.full_name,
      r.employee_code,
      r.branch_name,
      eventTime(r.check_in_at, r.timezone, r.work_date),
      eventTime(r.break_start_at, r.timezone, r.work_date),
      eventTime(r.break_end_at, r.timezone, r.work_date),
      eventTime(r.check_out_at, r.timezone, r.work_date),
      String(r.break_minutes),
      formatMinutes(r.worked_minutes),
      String(r.is_late ? (r.late_minutes ?? 0) : 0),
      r.state === "complete" ? "Completa" : "Incompleta",
      METHOD_LABELS[r.method] ?? r.method,
      String(r.corrections),
      specialDayText(r.special_day, r.special_label),
      r.off_schedule ? "Sí" : "",
      commissionText(r.commission_id, r.commission_destination),
    ]),
  };
}

export function summaryTable(rows: SummaryRow[]): ReportTable {
  return {
    name: "Resumen por periodo",
    columns: [
      { header: "Colaborador", width: 28 },
      { header: "Código", width: 11 },
      { header: "Sucursal", width: 18 },
      { header: "Días trabajados", width: 16, align: "right" },
      { header: "Retardos", width: 11, align: "right" },
      { header: "Minutos de retardo", width: 19, align: "right" },
      { header: "Jornadas incompletas", width: 21, align: "right" },
      { header: "Horas totales", width: 14, align: "right" },
      { header: "Vacaciones (días)", width: 18, align: "right" },
      { header: "Permiso con goce (días)", width: 24, align: "right" },
      { header: "Permiso sin goce (días)", width: 24, align: "right" },
      { header: "Incapacidad (días)", width: 19, align: "right" },
      { header: "Faltas injustificadas", width: 21, align: "right" },
      { header: "Festivos (días)", width: 16, align: "right" },
      { header: "Trabajó en día especial", width: 24, align: "right" },
      { header: "Días en comisión", width: 18, align: "right" },
    ],
    rows: rows.map((r) => [
      r.full_name,
      r.employee_code,
      r.branch_name,
      String(r.days_worked),
      String(r.late_count),
      String(r.late_minutes_total),
      String(r.incomplete_count),
      formatMinutes(r.worked_minutes),
      String(r.vacation_days),
      String(r.paid_leave_days),
      String(r.unpaid_leave_days),
      String(r.medical_leave_days),
      String(r.unjustified_days),
      String(r.holiday_days),
      String(r.worked_special_days),
      String(r.commission_days),
    ]),
  };
}

export function absencesTable(rows: AbsenceRow[]): ReportTable {
  return {
    name: "Ausencias y festivos",
    columns: [
      { header: "Fecha", width: 12 },
      { header: "Colaborador", width: 28 },
      { header: "Código", width: 11 },
      { header: "Sucursal", width: 18 },
      { header: "Tipo", width: 22 },
      { header: "Detalle / motivo", width: 40 },
      { header: "Trabajó ese día", width: 16 },
    ],
    rows: rows.map((r) => [
      formatDateKey(r.day),
      r.full_name,
      r.employee_code,
      r.branch_name,
      SPECIAL_DAY_LABELS[r.kind] ?? r.kind,
      r.label,
      r.worked ? "Sí" : "No",
    ]),
  };
}

export function incidentsTable(rows: IncidentRow[]): ReportTable {
  return {
    name: "Incidencias",
    columns: [
      { header: "Fecha", width: 12 },
      { header: "Colaborador", width: 28 },
      { header: "Sucursal", width: 18 },
      { header: "Tipo", width: 20 },
      { header: "Estado", width: 12 },
      { header: "Detalle", width: 40 },
      { header: "Nota de resolución", width: 34 },
    ],
    rows: rows.map((r) => [
      formatDateKey(r.incident_date),
      r.full_name,
      r.branch_name,
      INCIDENT_TYPE_LABELS[r.type as IncidentType] ?? r.type,
      INCIDENT_STATUS_LABELS[r.status] ?? r.status,
      r.detail ?? "",
      r.resolution_note ?? "",
    ]),
  };
}

/** CSV con BOM (Excel en español lo abre bien) y protección contra inyección de fórmulas. */
export function toCsv(table: ReportTable, preamble: string[][] = []): string {
  const cell = (v: string) => {
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const lines = [
    ...preamble.map((r) => r.map(cell).join(",")),
    ...(preamble.length ? [""] : []),
    table.columns.map((c) => cell(c.header)).join(","),
    ...table.rows.map((r) => r.map(cell).join(",")),
  ];
  return `﻿${lines.join("\r\n")}\r\n`;
}
