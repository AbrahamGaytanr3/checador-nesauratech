"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/auth/actions";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrors, formToObject } from "@/lib/validation/auth";
import {
  assignmentSchema,
  endAssignmentSchema,
  manualEventSchema,
  resolveIncidentSchema,
  scheduleSchema,
  voidEventSchema,
} from "@/lib/validation/ops";
import { opsErrorMessage } from "./errors";
import { localDateTimeToUtc } from "./time";

const idSchema = z.uuid();

/**
 * Permisos en la acción solo para dar un mensaje claro; la protección real es RLS
 * (horarios: admin) y las funciones fn_* (correcciones e incidencias con alcance).
 */
async function requireRole(kind: "admin" | "manager") {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  const allowed = kind === "admin" ? ctx.isAdmin : ctx.canManage;
  if (!ctx.company || !allowed) {
    const message =
      kind === "admin" ? "Solo un administrador puede hacer esto." : "No tienes permiso para hacer esto.";
    return { ctx: null, denied: { status: "error", message } as FormState };
  }
  return { ctx: { ...ctx, company: ctx.company }, denied: null };
}

function readId(formData: FormData, key = "id"): string | null {
  const parsed = idSchema.safeParse(formData.get(key));
  return parsed.success ? parsed.data : null;
}

// ───────────────────────── Horarios ─────────────────────────
export async function saveScheduleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const days = formData.getAll("days");
  // Los días se conservan como "1,2,3" para volver a marcar las casillas tras un error.
  const raw = { ...formToObject(formData), days: days.join(",") };
  const parsed = scheduleSchema.safeParse({ ...raw, days });
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireRole("admin");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const values = {
    name: parsed.data.name,
    branch_id: parsed.data.branchId,
    start_time: parsed.data.startTime,
    end_time: parsed.data.endTime,
    break_minutes: parsed.data.breakMinutes,
    tolerance_minutes: parsed.data.toleranceMinutes,
    days_of_week: parsed.data.days,
  };
  const id = readId(formData);
  if (!id) {
    const { data, error } = await supabase
      .from("schedules")
      .insert({ ...values, company_id: ctx.company.id })
      .select("id")
      .single();
    if (error) return { status: "error", message: opsErrorMessage(error), values: raw };
    redirect(`/horarios/${data.id}?aviso=creado`);
  }
  const { data, error } = await supabase.from("schedules").update(values).eq("id", id).select("id");
  if (error) return { status: "error", message: opsErrorMessage(error), values: raw };
  if (!data?.length) return { status: "error", message: "No encontramos ese horario.", values: raw };
  refresh();
  return { status: "success", message: "Horario guardado.", values: raw };
}

export async function setScheduleActiveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = readId(formData);
  // Mismo contrato que StatusToggle: status = "active" | "inactive".
  const status = z.enum(["active", "inactive"]).safeParse(formData.get("status"));
  if (!id || !status.success) return { status: "error", message: "Datos inválidos." };
  const active = status.data === "active";
  const { ctx, denied } = await requireRole("admin");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("schedules")
    .update({ active })
    .eq("id", id)
    .select("id");
  if (error) return { status: "error", message: opsErrorMessage(error) };
  if (!data?.length) return { status: "error", message: "No encontramos ese horario." };
  refresh();
  return { status: "success", message: active ? "Horario activado." : "Horario desactivado." };
}

export async function addAssignmentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = assignmentSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireRole("admin");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  // El traslape, la sucursal y el horario inactivo los valida la base de datos.
  const { error } = await supabase.from("employee_schedules").insert({
    company_id: ctx.company.id,
    employee_id: parsed.data.employeeId,
    schedule_id: parsed.data.scheduleId,
    effective_from: parsed.data.effectiveFrom,
    effective_to: parsed.data.effectiveTo,
  });
  if (error) return { status: "error", message: opsErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Horario asignado." };
}

export async function endAssignmentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = endAssignmentSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { status: "error", message: "Elige una fecha de fin válida." };
  const { ctx, denied } = await requireRole("admin");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const { data: current } = await supabase
    .from("employee_schedules")
    .select("effective_from")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!current) return { status: "error", message: "No encontramos esa asignación." };
  if (parsed.data.effectiveTo < current.effective_from) {
    return { status: "error", message: "El fin no puede ser antes del inicio de la vigencia." };
  }
  const { error } = await supabase
    .from("employee_schedules")
    .update({ effective_to: parsed.data.effectiveTo })
    .eq("id", parsed.data.id);
  if (error) return { status: "error", message: opsErrorMessage(error) };
  refresh();
  return { status: "success", message: "Vigencia terminada." };
}

// ───────────────────────── Incidencias ─────────────────────────
export async function resolveIncidentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = resolveIncidentSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireRole("manager");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_resolve_incident", {
    p_incident_id: parsed.data.id,
    p_status: parsed.data.status,
    p_note: parsed.data.note,
  });
  if (error) return { status: "error", message: opsErrorMessage(error), values: raw };
  refresh();
  return {
    status: "success",
    message: parsed.data.status === "resolved" ? "Incidencia resuelta." : "Incidencia descartada.",
  };
}

// ───────────────────────── Correcciones (RN-07) ─────────────────────────
export async function voidEventAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = voidEventSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireRole("manager");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_correct_attendance", {
    p_action: "void",
    p_reason: parsed.data.reason,
    p_event_id: parsed.data.eventId,
  });
  if (error) return { status: "error", message: opsErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Registro anulado. El cambio quedó en la auditoría." };
}

export async function addManualEventAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = manualEventSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireRole("manager");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  // La hora se escribe en la zona de la sucursal del colaborador (RN-05).
  const { data: employee } = await supabase
    .from("employees")
    .select("branch_id")
    .eq("id", parsed.data.employeeId)
    .maybeSingle();
  if (!employee) return { status: "error", message: "No tienes permiso sobre este colaborador.", values: raw };
  const { data: branch } = await supabase
    .from("branches")
    .select("timezone")
    .eq("id", employee.branch_id)
    .maybeSingle();
  if (!branch) return { status: "error", message: "No encontramos la sucursal del colaborador.", values: raw };

  const instant = localDateTimeToUtc(parsed.data.localDateTime, branch.timezone ?? ctx.company.timezone);
  const { error } = await supabase.rpc("fn_correct_attendance", {
    p_action: "add",
    p_reason: parsed.data.reason,
    p_employee_id: parsed.data.employeeId,
    p_event_type: parsed.data.eventType,
    p_timestamp: instant.toISOString(),
  });
  if (error) return { status: "error", message: opsErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Registro manual agregado. El cambio quedó en la auditoría." };
}
