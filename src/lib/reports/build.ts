import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { SessionContext } from "@/lib/auth/context";
import { todayKey } from "@/lib/ops/time";
import type { Database } from "@/lib/supabase/database.types";
import { INCIDENT_TYPE_LABELS, type IncidentType } from "@/lib/validation/ops";
import {
  PERIOD_LABELS,
  REPORT_LABELS,
  resolveRange,
  type DateRange,
  type ReportFilters,
  type ReportType,
} from "./filters";
import { loadReportData } from "./load";
import { absencesTable, dailyTable, formatDateKey, incidentsTable, summaryTable, type ReportTable } from "./tables";

export type BuiltReport =
  | { error: string }
  | {
      error?: undefined;
      range: DateRange;
      tables: Record<ReportType, ReportTable>;
      truncated: boolean;
      filtersLine: string;
      generatedAt: string;
    };

/** Calcula las tres tablas con los filtros dados. Una sola ruta de datos para la pantalla y la exportación. */
export async function buildReport(
  supabase: SupabaseClient<Database>,
  ctx: SessionContext & { company: NonNullable<SessionContext["company"]> },
  filters: ReportFilters,
  which: ReportType[] = ["diario", "resumen", "incidencias", "ausencias"],
): Promise<BuiltReport> {
  const tz = ctx.company.timezone;
  const resolved = resolveRange(filters, todayKey(tz));
  if (resolved.error !== undefined) return { error: resolved.error };
  const range = resolved.range;

  const data = await loadReportData(supabase, filters, range, {
    daily: which.includes("diario"),
    summary: which.includes("resumen"),
    incidents: which.includes("incidencias"),
    absences: which.includes("ausencias"),
  });

  const [{ data: branch }, { data: employee }] = await Promise.all([
    filters.sucursal
      ? supabase.from("branches").select("name").eq("id", filters.sucursal).maybeSingle()
      : Promise.resolve({ data: null }),
    filters.colaborador
      ? supabase.from("employees").select("full_name").eq("id", filters.colaborador).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const periodo = filters.periodo ?? "semana";
  const parts = [
    `${PERIOD_LABELS[periodo]}: ${formatDateKey(range.from)} al ${formatDateKey(range.to)}`,
    `Sucursal: ${filters.sucursal ? (branch?.name ?? "—") : "Todas"}`,
    `Colaborador: ${filters.colaborador ? (employee?.full_name ?? "—") : "Todos"}`,
    `Tipo de incidencia: ${filters.tipo ? INCIDENT_TYPE_LABELS[filters.tipo as IncidentType] : "Todos"}`,
  ];

  return {
    range,
    truncated: data.truncated,
    tables: {
      diario: dailyTable(data.daily),
      resumen: summaryTable(data.summary),
      incidencias: incidentsTable(data.incidents),
      ausencias: absencesTable(data.absences),
    },
    filtersLine: parts.join(" · "),
    generatedAt: new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short", timeZone: tz }).format(new Date()),
  };
}

export { REPORT_LABELS };
