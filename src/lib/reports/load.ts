import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { DateRange, ReportFilters } from "./filters";
import type { AbsenceRow, IncidentRow, ShiftRow, SummaryRow } from "./tables";

type Client = SupabaseClient<Database>;

const PAGE = 1000; // límite por petición de PostgREST
/** Tope de filas por reporte; si se alcanza se avisa en pantalla y en el archivo. */
export const MAX_ROWS = 20_000;

export type ReportData = {
  daily: ShiftRow[];
  summary: SummaryRow[];
  incidents: IncidentRow[];
  absences: AbsenceRow[];
  truncated: boolean;
};

type Which = { daily: boolean; summary: boolean; incidents: boolean; absences: boolean };

async function pageAll<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await fetchPage(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

/**
 * Carga los reportes con el cliente de SESIÓN: RLS decide qué ve cada rol
 * (un supervisor solo recibe lo de su alcance). El cálculo está en SQL (fn_attendance_*).
 */
export async function loadReportData(
  supabase: Client,
  filters: Pick<ReportFilters, "sucursal" | "colaborador" | "tipo">,
  range: DateRange,
  which: Which,
): Promise<ReportData> {
  const args = {
    p_from: range.from,
    p_to: range.to,
    p_branch_id: filters.sucursal,
    p_employee_id: filters.colaborador,
  };
  let truncated = false;

  let daily: ShiftRow[] = [];
  if (which.daily) {
    const r = await pageAll<ShiftRow>((a, b) =>
      supabase.rpc("fn_attendance_report", args).range(a, b) as unknown as PromiseLike<{
        data: ShiftRow[] | null;
        error: { message: string } | null;
      }>,
    );
    daily = r.rows;
    truncated ||= r.truncated;
  }

  let summary: SummaryRow[] = [];
  if (which.summary) {
    const r = await pageAll<SummaryRow>((a, b) =>
      supabase.rpc("fn_attendance_summary", args).range(a, b) as unknown as PromiseLike<{
        data: SummaryRow[] | null;
        error: { message: string } | null;
      }>,
    );
    summary = r.rows;
    truncated ||= r.truncated;
  }

  let absences: AbsenceRow[] = [];
  if (which.absences) {
    const r = await pageAll<AbsenceRow>((a, b) =>
      supabase.rpc("fn_absence_report", args).range(a, b) as unknown as PromiseLike<{
        data: AbsenceRow[] | null;
        error: { message: string } | null;
      }>,
    );
    absences = r.rows;
    truncated ||= r.truncated;
  }

  let incidents: IncidentRow[] = [];
  if (which.incidents) {
    const [{ data: employees, error: e1 }, { data: branches, error: e2 }] = await Promise.all([
      supabase.from("employees").select("id, full_name, branch_id"),
      supabase.from("branches").select("id, name"),
    ]);
    if (e1 || e2) throw new Error((e1 ?? e2)!.message);
    const branchName = new Map((branches ?? []).map((b) => [b.id, b.name]));
    const emp = new Map((employees ?? []).map((e) => [e.id, e]));
    const allowed = (employees ?? [])
      .filter((e) => (!filters.sucursal || e.branch_id === filters.sucursal) && (!filters.colaborador || e.id === filters.colaborador))
      .map((e) => e.id);

    if (allowed.length > 0) {
      const r = await pageAll((a, b) => {
        let q = supabase
          .from("incidents")
          .select("id, employee_id, incident_date, type, status, detail, resolution_note")
          .gte("incident_date", range.from)
          .lte("incident_date", range.to)
          .order("incident_date", { ascending: false })
          .order("id")
          .range(a, b);
        if (filters.tipo) q = q.eq("type", filters.tipo);
        if (filters.sucursal || filters.colaborador) q = q.in("employee_id", allowed);
        return q;
      });
      truncated ||= r.truncated;
      incidents = r.rows.map((i) => {
        const e = emp.get(i.employee_id);
        return {
          incident_date: i.incident_date,
          full_name: e?.full_name ?? "—",
          branch_name: e ? (branchName.get(e.branch_id) ?? "—") : "—",
          type: i.type,
          status: i.status,
          detail: i.detail,
          resolution_note: i.resolution_note,
        };
      });
    }
  }

  return { daily, summary, incidents, absences, truncated };
}
