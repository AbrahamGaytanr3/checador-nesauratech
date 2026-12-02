"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import type { FormState } from "@/lib/auth/actions";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  cancelAbsenceSchema,
  decideAbsenceSchema,
  holidaySchema,
  registerAbsenceSchema,
  removeHolidaySchema,
  requestAbsenceSchema,
} from "@/lib/validation/absences";
import { fieldErrors, formToObject } from "@/lib/validation/auth";
import { absenceErrorMessage } from "./errors";
import { checkDocument } from "./pdf";

const BUCKET = "absence-documents";

/** Permisos solo para dar un mensaje claro; la protección real son RLS y las funciones fn_*. */
async function requireContext(kind: "manager" | "employee") {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (!ctx.company) return { ctx: null, denied: { status: "error", message: "No tienes permiso para hacer esto." } as FormState };
  if (kind === "manager" && !ctx.canManage) {
    return { ctx: null, denied: { status: "error", message: "No tienes permiso para hacer esto." } as FormState };
  }
  if (kind === "employee" && !ctx.employee) {
    return { ctx: null, denied: { status: "error", message: "Tu cuenta no está vinculada a un colaborador." } as FormState };
  }
  return { ctx: { ...ctx, company: ctx.company }, denied: null };
}

/**
 * Sube el comprobante (si viene) al bucket privado con la sesión del usuario: las políticas de
 * storage validan que la ruta sea de su empresa y de un colaborador dentro de su alcance.
 */
async function uploadDocument(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  file: FormDataEntryValue | null,
  companyId: string,
  employeeId: string,
): Promise<{ path: string | null; error?: string }> {
  if (!(file instanceof File) || file.size === 0) return { path: null };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkDocument(bytes);
  if (!check.ok) return { path: null, error: check.message };
  const path = `${companyId}/${employeeId}/${randomUUID()}.pdf`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, {
    contentType: "application/pdf",
    upsert: false,
  });
  if (error) return { path: null, error: "No pudimos subir el comprobante. Intenta de nuevo." };
  return { path };
}

// ───────────────────────── Colaborador: solicita ─────────────────────────
export async function requestAbsenceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = requestAbsenceSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireContext("employee");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  let documentPath: string | null = null;
  if (parsed.data.type === "medical_leave") {
    const up = await uploadDocument(supabase, formData.get("document"), ctx.company.id, ctx.employee!.id);
    if (up.error) return { status: "error", errors: { document: up.error }, values: raw };
    documentPath = up.path;
  }
  const { error } = await supabase.rpc("fn_request_absence", {
    p_type: parsed.data.type,
    p_start: parsed.data.startDate,
    p_end: parsed.data.endDate,
    p_reason: parsed.data.reason,
    ...(documentPath ? { p_document_path: documentPath } : {}),
  });
  if (error) return { status: "error", message: absenceErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Solicitud enviada. Tu supervisor la revisará." };
}

export async function cancelOwnAbsenceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return cancelAbsence(formData, "employee");
}

// ───────────────────────── Gestión ─────────────────────────
export async function registerAbsenceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = registerAbsenceSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireContext("manager");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  // El colaborador debe estar a la vista de quien registra (RLS); así la ruta del PDF usa su empresa real.
  const { data: employee } = await supabase.from("employees").select("id, company_id").eq("id", parsed.data.employeeId).maybeSingle();
  if (!employee) return { status: "error", message: "No tienes permiso sobre este colaborador.", values: raw };

  let documentPath: string | null = null;
  if (parsed.data.type === "medical_leave") {
    const up = await uploadDocument(supabase, formData.get("document"), employee.company_id, employee.id);
    if (up.error) return { status: "error", errors: { document: up.error }, values: raw };
    documentPath = up.path;
  }
  const { error } = await supabase.rpc("fn_register_absence", {
    p_employee_id: parsed.data.employeeId,
    p_type: parsed.data.type,
    p_start: parsed.data.startDate,
    p_end: parsed.data.endDate,
    p_reason: parsed.data.reason,
    ...(documentPath ? { p_document_path: documentPath } : {}),
  });
  if (error) return { status: "error", message: absenceErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Ausencia registrada. Quedó en la auditoría." };
}

export async function decideAbsenceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = decideAbsenceSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireContext("manager");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_decide_absence", {
    p_absence_id: parsed.data.absenceId,
    p_approve: parsed.data.approve,
    p_note: parsed.data.note ?? null,
  });
  if (error) return { status: "error", message: absenceErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: parsed.data.approve ? "Solicitud aprobada." : "Solicitud rechazada." };
}

export async function cancelAbsenceByManagerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return cancelAbsence(formData, "manager");
}

async function cancelAbsence(formData: FormData, kind: "manager" | "employee"): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = cancelAbsenceSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireContext(kind);
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_cancel_absence", {
    p_absence_id: parsed.data.absenceId,
    ...(parsed.data.reason ? { p_reason: parsed.data.reason } : {}),
  });
  if (error) return { status: "error", message: absenceErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Ausencia cancelada." };
}

// ───────────────────────── Festivos propios ─────────────────────────
export async function setHolidayAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = holidaySchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireContext("manager");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_set_holiday", {
    p_branch_id: parsed.data.branchId,
    p_date: parsed.data.date,
    p_name: parsed.data.name,
  });
  if (error) return { status: "error", message: absenceErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Festivo agregado. Ya no se generarán faltas ese día." };
}

export async function removeHolidayAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = removeHolidaySchema.safeParse(formToObject(formData));
  if (!parsed.success) return { status: "error", message: "Selección inválida." };
  const { ctx, denied } = await requireContext("manager");
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_remove_holiday", { p_holiday_id: parsed.data.holidayId });
  if (error) return { status: "error", message: absenceErrorMessage(error) };
  refresh();
  return { status: "success", message: "Festivo eliminado." };
}
