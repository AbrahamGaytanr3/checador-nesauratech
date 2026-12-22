"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/auth/actions";
import { getSessionContext } from "@/lib/auth/session";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrors, formToObject } from "@/lib/validation/auth";
import {
  branchSchema,
  employeeSchema,
  geofenceSchema,
  invitationRequestSchema,
  registrationRulesSchema,
  remoteDaysSchema,
  roleSchema,
} from "@/lib/validation/team";
import { handleInvitation } from "./invitations";
import { dbErrorMessage } from "./errors";

const idSchema = z.uuid();

/** Toda acción de este archivo exige administrador; RLS y las fn_* lo vuelven a validar. */
async function requireAdminAction() {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (!ctx.company || !ctx.isAdmin) {
    return { ctx: null, denied: { status: "error", message: "Solo un administrador puede hacer esto." } as FormState };
  }
  return { ctx: { ...ctx, company: ctx.company }, denied: null };
}

function readId(formData: FormData, key = "id"): string | null {
  const parsed = idSchema.safeParse(formData.get(key));
  return parsed.success ? parsed.data : null;
}

// ───────────────────────── Sucursales ─────────────────────────
export async function saveBranchAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = branchSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireAdminAction();
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const values = {
    name: parsed.data.name,
    address: parsed.data.address,
    timezone: parsed.data.timezone,
    registration_method: parsed.data.registrationMethod,
  };
  const id = readId(formData);

  if (!id) {
    const { data, error } = await supabase
      .from("branches")
      .insert({ ...values, company_id: ctx.company.id })
      .select("id")
      .single();
    if (error) return { status: "error", ...branchDbError(error), values: raw };
    redirect(`/sucursales/${data.id}?aviso=creada`);
  }

  const { data, error } = await supabase.from("branches").update(values).eq("id", id).select("id");
  if (error) return { status: "error", ...branchDbError(error), values: raw };
  if (!data?.length) return { status: "error", message: "No encontramos esa sucursal.", values: raw };
  refresh();
  return { status: "success", message: "Sucursal guardada.", values: raw };
}

function branchDbError(error: { code?: string; message?: string }): Pick<FormState, "message" | "errors"> {
  if (error.code === "23505") return { errors: { name: "Ya tienes una sucursal con ese nombre." } };
  return { message: dbErrorMessage(error) };
}

export async function setBranchStatusAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = readId(formData);
  const status = z.enum(["active", "inactive"]).safeParse(formData.get("status"));
  if (!id || !status.success) return { status: "error", message: "Datos inválidos." };
  const { ctx, denied } = await requireAdminAction();
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("branches")
    .update({ status: status.data })
    .eq("id", id)
    .select("id");
  if (error) return { status: "error", message: dbErrorMessage(error) };
  if (!data?.length) return { status: "error", message: "No encontramos esa sucursal." };
  refresh();
  return {
    status: "success",
    message: status.data === "active" ? "Sucursal activada." : "Sucursal desactivada.",
  };
}

export async function saveGeofenceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const branchId = readId(formData, "branchId");
  const parsed = geofenceSchema.safeParse(raw);
  if (!branchId) return { status: "error", message: "Sucursal inválida.", values: raw };
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireAdminAction();
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const values = {
    center_lat: parsed.data.centerLat,
    center_lng: parsed.data.centerLng,
    radius_m: parsed.data.radiusM,
    active: true,
  };
  const { data: existing } = await supabase
    .from("geofences")
    .select("id")
    .eq("branch_id", branchId)
    .order("created_at")
    .limit(1)
    .maybeSingle();

  const { error } = existing
    ? await supabase.from("geofences").update(values).eq("id", existing.id)
    : await supabase
        .from("geofences")
        .insert({ ...values, branch_id: branchId, company_id: ctx.company.id });
  if (error) return { status: "error", message: dbErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Geocerca guardada.", values: raw };
}

// ───────────────────────── Colaboradores ─────────────────────────
export async function saveEmployeeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = employeeSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireAdminAction();
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const id = readId(formData);
  const days = remoteDaysSchema.safeParse(formData.getAll("remoteDays"));
  if (!days.success) return { status: "error", errors: { remoteDays: "Días de teletrabajo inválidos." }, values: raw };
  // Presencial no lleva días remotos; teletrabajo total tampoco necesita lista.
  const remoteDays = d.workMode === "hybrid" ? days.data : [];
  if (d.workMode === "hybrid" && remoteDays.length === 0) {
    return { status: "error", errors: { remoteDays: "Elige al menos un día de teletrabajo para el esquema híbrido." }, values: raw };
  }
  const identity = { curp: d.curp, job_title: d.jobTitle, work_mode: d.workMode, remote_days: remoteDays };

  if (id) {
    const { data: current } = await supabase
      .from("employees")
      .select("user_id, email")
      .eq("id", id)
      .maybeSingle();
    if (!current) return { status: "error", message: "No encontramos a ese colaborador.", values: raw };
    // El correo de una cuenta ya creada es el de inicio de sesión: no se cambia aquí.
    if (current.user_id && (current.email ?? null) !== d.email) {
      return {
        status: "error",
        errors: { email: "Esta persona ya tiene cuenta; su correo no se puede cambiar aquí." },
        values: raw,
      };
    }
    const { error } = await supabase
      .from("employees")
      .update({
        employee_code: d.employeeCode,
        full_name: d.fullName,
        email: d.email,
        branch_id: d.branchId,
        ...identity,
      })
      .eq("id", id);
    if (error) return { status: "error", ...employeeDbError(error), values: raw };
    refresh();
    return { status: "success", message: "Datos guardados.", values: raw };
  }

  const { data, error } = await supabase
    .from("employees")
    .insert({
      company_id: ctx.company.id,
      employee_code: d.employeeCode,
      full_name: d.fullName,
      email: d.email,
      branch_id: d.branchId,
      ...identity,
    })
    .select("id")
    .single();
  if (error) return { status: "error", ...employeeDbError(error), values: raw };

  let aviso = "creado";
  if (raw.invite === "on" && d.email) {
    const invitation = await runInvitation({
      employeeId: data.id,
      role: raw.role,
      scopeBranchId: raw.scopeBranchId,
    });
    aviso = invitation.body.ok ? "invitado" : `invitacion-fallida:${invitation.body.code}`;
  }
  redirect(`/personal/${data.id}?aviso=${encodeURIComponent(aviso)}`);
}

function employeeDbError(error: { code?: string; message?: string }): Pick<FormState, "message" | "errors"> {
  if (error.code === "23505" && error.message?.includes("employee_code")) {
    return { errors: { employeeCode: "Ese número de empleado ya existe en tu empresa." } };
  }
  if (error.code === "23505" && error.message?.includes("email")) {
    return { errors: { email: "Ese correo ya está registrado." } };
  }
  if (error.code === "23514" && error.message?.includes("curp")) {
    return { errors: { curp: "La CURP no es válida: revisa que esté completa y correcta." } };
  }
  return { message: dbErrorMessage(error) };
}

export async function setEmployeeStatusAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = readId(formData);
  const status = z.enum(["active", "inactive"]).safeParse(formData.get("status"));
  if (!id || !status.success) return { status: "error", message: "Datos inválidos." };
  const { ctx, denied } = await requireAdminAction();
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("employees")
    .update({ status: status.data })
    .eq("id", id)
    .select("id");
  if (error) return { status: "error", message: dbErrorMessage(error) };
  if (!data?.length) return { status: "error", message: "No encontramos a ese colaborador." };
  refresh();
  return {
    status: "success",
    message:
      status.data === "inactive"
        ? "Colaborador dado de baja. Su historial se conserva."
        : "Colaborador reactivado.",
  };
}

export async function setRoleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const id = readId(formData);
  const parsed = roleSchema.safeParse(raw);
  if (!id) return { status: "error", message: "Colaborador inválido.", values: raw };
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireAdminAction();
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_set_member_role", {
    p_employee_id: id,
    p_role: parsed.data.role,
    ...(parsed.data.scopeBranchId ? { p_scope_branch_id: parsed.data.scopeBranchId } : {}),
  });
  if (error) return { status: "error", message: dbErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Rol actualizado.", values: raw };
}

// ───────────────────────── Invitaciones ─────────────────────────
async function runInvitation(input: Record<string, unknown>) {
  return handleInvitation(
    {
      session: await createSupabaseServerClient(),
      getAdmin: createSupabaseAdminClient,
      appUrl: getPublicEnv().NEXT_PUBLIC_APP_URL,
    },
    input,
  );
}

export async function inviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = invitationRequestSchema.safeParse({
    employeeId: raw.id,
    role: raw.role,
    scopeBranchId: raw.scopeBranchId,
  });
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const result = await runInvitation(parsed.data);
  if (result.body.ok) refresh();
  return {
    status: result.body.ok ? "success" : "error",
    message: result.body.message,
    values: raw,
  };
}

// ───────────────────────── Reglas de registro ─────────────────────────
export async function saveRulesAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = registrationRulesSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const { ctx, denied } = await requireAdminAction();
  if (!ctx) return denied;

  const supabase = await createSupabaseServerClient();
  // RLS (companies_update) y los CHECK de la tabla son la protección real.
  const { data, error } = await supabase
    .from("companies")
    .update({
      registration_method: parsed.data.registrationMethod,
      qr_ttl_seconds: parsed.data.qrTtlSeconds,
      gps_max_accuracy_m: parsed.data.gpsMaxAccuracyM,
      gps_tolerance_m: parsed.data.gpsToleranceM,
    })
    .eq("id", ctx.company.id)
    .select("id");
  if (error) return { status: "error", message: dbErrorMessage(error), values: raw };
  if (!data?.length) return { status: "error", message: "No se pudieron guardar las reglas.", values: raw };
  refresh();
  return { status: "success", message: "Reglas guardadas. Aplican desde el siguiente registro.", values: raw };
}
