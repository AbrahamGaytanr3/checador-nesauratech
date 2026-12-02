import { z } from "zod";
import { addDays, startOfWeek } from "@/lib/attendance/format";
import { INCIDENT_TYPES } from "@/lib/validation/ops";

export const REPORT_TYPES = ["diario", "resumen", "incidencias", "ausencias"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];
export const REPORT_LABELS: Record<ReportType, string> = {
  diario: "Asistencia diaria",
  resumen: "Resumen por periodo",
  incidencias: "Incidencias",
  ausencias: "Ausencias y festivos",
};

export const PERIODS = ["hoy", "semana", "quincena", "mes", "rango"] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_LABELS: Record<Period, string> = {
  hoy: "Hoy",
  semana: "Esta semana",
  quincena: "Quincena actual",
  mes: "Mes actual",
  rango: "Rango de fechas",
};

/** El servidor limita el rango a 92 días (fn_attendance_report). */
export const MAX_RANGE_DAYS = 92;

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optionalParam = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (Array.isArray(v) ? v[0] : v === "" ? undefined : v), schema.optional().catch(undefined));

export const reportFiltersSchema = z.object({
  reporte: optionalParam(z.enum(REPORT_TYPES)),
  periodo: optionalParam(z.enum(PERIODS)),
  desde: optionalParam(dateKey),
  hasta: optionalParam(dateKey),
  sucursal: optionalParam(z.uuid()),
  colaborador: optionalParam(z.uuid()),
  tipo: optionalParam(z.enum(INCIDENT_TYPES)),
});
export type ReportFilters = z.infer<typeof reportFiltersSchema>;

const strictParam = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === "" ? undefined : v), schema.optional());

/** Parámetros de la API de exportación: estrictos (un valor inválido es 400, no se ignora). */
export const exportParamsSchema = z
  .object({
    reporte: strictParam(z.enum(REPORT_TYPES)),
    periodo: strictParam(z.enum(PERIODS)),
    desde: strictParam(dateKey),
    hasta: strictParam(dateKey),
    sucursal: strictParam(z.uuid()),
    colaborador: strictParam(z.uuid()),
    tipo: strictParam(z.enum(INCIDENT_TYPES)),
    formato: strictParam(z.enum(["xlsx", "csv"])),
  })
  .strict();

export type DateRange = { from: string; to: string };

function isRealDate(key: string): boolean {
  const d = new Date(`${key}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === key;
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Resuelve el periodo a fechas locales de la empresa. Devuelve un error legible si el rango no es válido. */
export function resolveRange(
  filters: Pick<ReportFilters, "periodo" | "desde" | "hasta">,
  today: string,
): { range: DateRange; error?: undefined } | { range?: undefined; error: string } {
  const periodo = filters.periodo ?? "semana";
  const monthStart = `${today.slice(0, 8)}01`;
  const nextMonth = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 1))
    .toISOString()
    .slice(0, 10);
  const monthEnd = addDays(nextMonth, -1);

  switch (periodo) {
    case "hoy":
      return { range: { from: today, to: today } };
    case "semana": {
      const from = startOfWeek(today);
      return { range: { from, to: addDays(from, 6) } };
    }
    case "quincena":
      return Number(today.slice(8, 10)) <= 15
        ? { range: { from: monthStart, to: `${today.slice(0, 8)}15` } }
        : { range: { from: `${today.slice(0, 8)}16`, to: monthEnd } };
    case "mes":
      return { range: { from: monthStart, to: monthEnd } };
    case "rango": {
      const { desde, hasta } = filters;
      if (!desde || !hasta) return { error: "Indica las fechas Desde y Hasta." };
      if (!isRealDate(desde) || !isRealDate(hasta)) return { error: "Las fechas no son válidas." };
      if (hasta < desde) return { error: "La fecha Hasta no puede ser anterior a Desde." };
      if (daysBetween(desde, hasta) > MAX_RANGE_DAYS) {
        return { error: `El rango máximo es de ${MAX_RANGE_DAYS} días.` };
      }
      return { range: { from: desde, to: hasta } };
    }
  }
}
