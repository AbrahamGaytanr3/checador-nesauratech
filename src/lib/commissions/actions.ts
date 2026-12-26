"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { refresh } from "next/cache";
import type { FormState } from "@/lib/auth/actions";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrors, formToObject } from "@/lib/validation/auth";
import {
  cancelCommissionSchema,
  clearCommissionShiftSchema,
  commissionShiftSchema,
  createCommissionBatchSchema,
  cancelCommissionGroupSchema,
  shiftFieldsSchema,
  updateCommissionDatesSchema,
} from "@/lib/validation/commissions";
import { jornadaErrorMessage } from "@/lib/jornada/errors";
import { commissionErrorMessage } from "./errors";

/** Permisos solo para dar un mensaje claro; la protección real son RLS y las funciones fn_*. */
async function requireManagerContext() {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (!ctx.company || !ctx.canManage) {
    return { ok: false as const, denied: { status: "error", message: "No tienes permiso para hacer esto." } as FormState };
  }
  return { ok: true as const };
}

/** Los días del turno se conservan como "1,2,3" para volver a marcar las casillas tras un error. */
function shiftRaw(formData: FormData): { raw: Record<string, string>; days: FormDataEntryValue[] } {
  const days = formData.getAll("days");
  return { raw: { ...formToObject(formData), days: days.join(",") }, days };
}

/** Respuesta de fn_create_commission_batch (se valida: no se confía a ciegas en el JSON). */
const batchResponseSchema = z.object({
  group_id: z.string(),
  creadas: z.array(z.object({ employee_id: z.string(), commission_id: z.string() })),
  fallidas: z.array(
    z.object({ employee_id: z.string(), code: z.string().nullable().optional(), hint: z.string().nullable().optional() }),
  ),
});

/**
 * Crea la comisión para uno o varios colaboradores. Cada uno conserva su comisión individual
 * (mismo destino y fechas) y comparten un grupo para operarlas juntas.
 */
export async function createCommissionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { raw, days } = shiftRaw(formData);
  // Los colaboradores elegidos llegan como varias casillas con el mismo nombre.
  const employeeIds = formData.getAll("employeeIds").filter((v): v is string => typeof v === "string");
  raw.employeeIds = employeeIds.join(",");

  const parsed = createCommissionBatchSchema.safeParse(raw);
  const useShift = raw.useShift === "on";
  const shift = useShift ? shiftFieldsSchema.safeParse({ ...raw, days }) : null;
  if (!parsed.success || (shift && !shift.success)) {
    return {
      status: "error",
      errors: {
        ...(parsed.success ? {} : fieldErrors(parsed.error)),
        ...(shift && !shift.success ? fieldErrors(shift.error) : {}),
      },
      values: raw,
    };
  }
  const guard = await requireManagerContext();
  if (!guard.ok) return guard.denied;

  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { data, error } = await supabase.rpc("fn_create_commission_batch", {
    p_employee_ids: d.employeeIds,
    p_destination_name: d.destinationName,
    p_dest_lat: d.destLat,
    p_dest_lng: d.destLng,
    p_radius_m: d.radiusM,
    p_timezone: d.timezone,
    p_starts_on: d.startsOn,
    p_ends_on: d.endsOn,
    ...(d.notes ? { p_notes: d.notes } : {}),
  });
  if (error) return { status: "error", message: jornadaErrorMessage(error), values: raw };

  const result = batchResponseSchema.safeParse(data);
  if (!result.success) {
    refresh();
    return { status: "error", message: "Las comisiones se procesaron pero el servidor respondió con un formato inesperado. Revisa la lista.", values: raw };
  }
  const { creadas, fallidas, group_id: groupId } = result.data;

  // Nombres de los que fallaron, para decir quién y por qué.
  let failedText = "";
  if (fallidas.length > 0) {
    const { data: people } = await supabase
      .from("employees")
      .select("id, full_name")
      .in("id", fallidas.map((f) => f.employee_id));
    const nameOf = new Map((people ?? []).map((p) => [p.id, p.full_name]));
    failedText =
      " No se pudo crear para: " +
      fallidas
        .map((f) => `${nameOf.get(f.employee_id) ?? "colaborador"} (${commissionErrorMessage({ message: f.code })})`)
        .join("; ");
  }

  let shiftText = "";
  if (shift?.success) {
    const { error: shiftError } = await supabase.rpc("fn_set_commission_group_shift", {
      p_group_id: groupId,
      p_start_time: shift.data.startTime,
      p_end_time: shift.data.endTime,
      p_break_minutes: shift.data.breakMinutes,
      p_tolerance_minutes: shift.data.toleranceMinutes,
      p_days: shift.data.days,
    });
    shiftText = shiftError
      ? ` El turno especial NO se aplicó: ${commissionErrorMessage(shiftError)} Ábrelas en la lista y usa «Turno especial» para intentarlo de nuevo.`
      : " Con turno especial.";
  }

  refresh();
  const n = creadas.length;
  return {
    status: "success",
    message: `${n === 1 ? "Comisión creada" : `${n} comisiones creadas`}. Desde su fecha de inicio ${n === 1 ? "el colaborador registra" : "los colaboradores registran"} en el destino.${shiftText}${failedText}`,
  };
}

/** Cancela las comisiones vigentes de un grupo de una sola vez. */
export async function cancelCommissionGroupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = cancelCommissionGroupSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const guard = await requireManagerContext();
  if (!guard.ok) return guard.denied;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("fn_cancel_commission_group", {
    p_group_id: parsed.data.groupId,
    p_reason: parsed.data.reason,
  });
  if (error) return { status: "error", message: jornadaErrorMessage(error), values: raw };
  refresh();
  const n = typeof data === "number" ? data : 0;
  return { status: "success", message: `${n === 1 ? "Se canceló 1 comisión" : `Se cancelaron ${n} comisiones`} del grupo. Los registros ya hechos se conservan.` };
}

export async function cancelCommissionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = cancelCommissionSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const guard = await requireManagerContext();
  if (!guard.ok) return guard.denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_cancel_commission", {
    p_id: parsed.data.commissionId,
    p_reason: parsed.data.reason,
  });
  if (error) return { status: "error", message: commissionErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Comisión cancelada. Los registros ya hechos se conservan." };
}

export async function updateCommissionDatesAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = updateCommissionDatesSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const guard = await requireManagerContext();
  if (!guard.ok) return guard.denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_update_commission_dates", {
    p_id: parsed.data.commissionId,
    p_starts_on: parsed.data.startsOn,
    p_ends_on: parsed.data.endsOn,
    p_reason: parsed.data.reason,
  });
  if (error) return { status: "error", message: commissionErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Fechas actualizadas. Los registros ya hechos se conservan." };
}

export async function setCommissionShiftAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { raw, days } = shiftRaw(formData);
  const parsed = commissionShiftSchema.safeParse({ ...raw, days });
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const guard = await requireManagerContext();
  if (!guard.ok) return guard.denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_set_commission_shift", {
    p_id: parsed.data.commissionId,
    p_start_time: parsed.data.startTime,
    p_end_time: parsed.data.endTime,
    p_break_minutes: parsed.data.breakMinutes,
    p_tolerance_minutes: parsed.data.toleranceMinutes,
    p_days: parsed.data.days,
  });
  if (error) return { status: "error", message: commissionErrorMessage(error), values: raw };
  refresh();
  return { status: "success", message: "Turno especial guardado. Rige durante las fechas de la comisión." };
}

export async function clearCommissionShiftAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = clearCommissionShiftSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", message: "Comisión inválida." };
  const guard = await requireManagerContext();
  if (!guard.ok) return guard.denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_clear_commission_shift", { p_id: parsed.data.commissionId });
  if (error) return { status: "error", message: commissionErrorMessage(error) };
  refresh();
  return { status: "success", message: "Turno especial quitado. El colaborador vuelve a su horario normal." };
}
