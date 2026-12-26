"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import type { FormState } from "@/lib/auth/actions";
import { getSessionContext } from "@/lib/auth/session";
import { localDateTimeToUtc } from "@/lib/ops/time";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrors, formToObject } from "@/lib/validation/auth";
import { alternativeSchema, decideCorrectionSchema, requestCorrectionSchema } from "@/lib/validation/jornada";
import { jornadaErrorMessage } from "./errors";

/** Zona horaria de la sucursal de un colaborador (RN-05: las horas se escriben como se ven en la sucursal). */
async function employeeTimezone(employeeId: string, fallback: string) {
  const supabase = await createSupabaseServerClient();
  const { data: employee } = await supabase.from("employees").select("branch_id").eq("id", employeeId).maybeSingle();
  if (!employee) return null;
  const { data: branch } = await supabase.from("branches").select("timezone").eq("id", employee.branch_id).maybeSingle();
  return branch?.timezone ?? fallback;
}

/** El colaborador pide aclarar, anular o agregar un registro de los últimos 15 días. */
export async function requestCorrectionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = requestCorrectionSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (!ctx.company || !ctx.employee) return { status: "error", message: "Tu cuenta no está vinculada a un colaborador activo.", values: raw };

  const d = parsed.data;
  let proposed: string | undefined;
  if (d.kind === "add" && d.time) {
    const tz = await employeeTimezone(ctx.employee.id, ctx.company.timezone);
    if (!tz) return { status: "error", message: "No encontramos tu sucursal.", values: raw };
    proposed = localDateTimeToUtc(`${d.workDate}T${d.time}`, tz).toISOString();
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_request_attendance_correction", {
    p_work_date: d.workDate,
    p_kind: d.kind,
    p_reason: d.reason,
    ...(d.eventId ? { p_event_id: d.eventId } : {}),
    ...(d.kind === "add" && d.eventType ? { p_event_type: d.eventType } : {}),
    ...(proposed ? { p_timestamp: proposed } : {}),
  });
  if (error) return { status: "error", message: jornadaErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Solicitud enviada. Tu supervisor la revisará; verás aquí la respuesta." };
}

/** Admin o supervisor aprueba o rechaza una solicitud de su alcance. */
export async function decideCorrectionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = decideCorrectionSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (!ctx.company || !ctx.canManage) return { status: "error", message: "No tienes permiso para hacer esto." };

  const approve = parsed.data.approve === "1";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_decide_attendance_correction", {
    p_id: parsed.data.requestId,
    p_approve: approve,
    ...(parsed.data.note ? { p_note: parsed.data.note } : {}),
  });
  if (error) return { status: "error", message: jornadaErrorMessage(error), values: raw };
  refresh();
  return {
    status: "success",
    message: approve ? "Solicitud aprobada. El cambio quedó registrado con su trazabilidad." : "Solicitud rechazada. El colaborador verá tu motivo.",
  };
}

/** Registro alterno: se captura después, conservando la hora original del movimiento. */
export async function registerAlternativeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = alternativeSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (!ctx.company || !ctx.canManage) return { status: "error", message: "No tienes permiso para hacer esto." };

  const d = parsed.data;
  const tz = await employeeTimezone(d.employeeId, ctx.company.timezone);
  if (!tz) return { status: "error", message: "No tienes permiso sobre este colaborador.", values: raw };
  const instant = localDateTimeToUtc(d.localDateTime, tz);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_register_alternative_attendance", {
    p_employee_id: d.employeeId,
    p_event_type: d.eventType,
    p_timestamp: instant.toISOString(),
    p_alt_reason: d.altReason,
    p_note: d.note,
  });
  if (error) return { status: "error", message: jornadaErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Registro alterno guardado con la hora original. Quedó en la auditoría." };
}
