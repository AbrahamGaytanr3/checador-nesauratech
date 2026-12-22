import { z } from "zod";
import type { Tone } from "@/components/ui";
import type { Database } from "@/lib/supabase/database.types";

/** Fila de fn_daily_attendance validada en el límite (CLAUDE.md §2: Zod en respuestas RPC). */
export const dailyRowSchema = z.object({
  employee_id: z.string(),
  employee_code: z.string(),
  full_name: z.string(),
  branch_id: z.string(),
  branch_name: z.string(),
  timezone: z.string(),
  schedule_id: z.string().nullable(),
  schedule_name: z.string().nullable(),
  start_time: z.string().nullable(),
  end_time: z.string().nullable(),
  crosses_midnight: z.boolean().nullable(),
  tolerance_minutes: z.number().nullable(),
  expected_start: z.string().nullable(),
  check_in_id: z.string().nullable(),
  check_in_at: z.string().nullable(),
  check_in_method: z.enum(["gps", "qr", "gps_qr", "manual"]).nullable(),
  last_event_type: z.enum(["check_in", "break_start", "break_end", "check_out"]).nullable(),
  last_event_at: z.string().nullable(),
  check_out_at: z.string().nullable(),
  state: z.enum(["not_started", "working", "on_break", "finished"]),
  late_minutes: z.number().nullable(),
  is_late: z.boolean(),
  open_incidents: z.number(),
  /** Entrada registrada fuera de la ventana de su horario (se muestra, pero sin retardo). */
  off_schedule: z.boolean(),
});
export type DailyRow = z.infer<typeof dailyRowSchema>;
export type DayState = DailyRow["state"];

export function parseDailyRows(raw: unknown): DailyRow[] {
  const parsed = z.array(dailyRowSchema).safeParse(raw ?? []);
  if (!parsed.success) throw new Error("Respuesta inesperada de fn_daily_attendance.");
  return parsed.data;
}

export const DAY_STATE_UI: Record<DayState, { label: string; tone: Tone }> = {
  not_started: { label: "Sin registro", tone: "neutral" },
  working: { label: "Trabajando", tone: "success" },
  on_break: { label: "En descanso", tone: "warning" },
  finished: { label: "Jornada terminada", tone: "info" },
};

export const ATTENDANCE_METHOD_LABELS: Record<Database["public"]["Enums"]["attendance_method"], string> = {
  gps: "GPS",
  qr: "QR",
  gps_qr: "GPS + QR",
  manual: "Manual",
  remote: "Teletrabajo",
};

export type DailySummary = {
  active: number;
  present: number;
  onBreak: number;
  late: number;
  /** Con horario ese día y sin entrada. */
  missing: number;
};

/**
 * Indicadores del día. "Presentes" = registraron entrada (incluye jornada terminada);
 * "Sin registro" solo cuenta a quien tenía horario ese día y no estaba cubierto por un festivo o una
 * ausencia aprobada (`coveredIds`, ids de colaboradores).
 */
export function summarize(rows: readonly DailyRow[], coveredIds: ReadonlySet<string> = new Set()): DailySummary {
  let present = 0;
  let onBreak = 0;
  let late = 0;
  let missing = 0;
  for (const r of rows) {
    if (r.check_in_id) present++;
    if (r.state === "on_break") onBreak++;
    if (r.is_late) late++;
    if (!r.check_in_id && r.schedule_id && !coveredIds.has(r.employee_id)) missing++;
  }
  return { active: rows.length, present, onBreak, late, missing };
}
