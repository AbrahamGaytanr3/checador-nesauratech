"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import type { FormState } from "@/lib/auth/actions";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrors, formToObject } from "@/lib/validation/auth";
import {
  cancelCommissionSchema,
  clearCommissionShiftSchema,
  commissionShiftSchema,
  createCommissionSchema,
  shiftFieldsSchema,
  updateCommissionDatesSchema,
} from "@/lib/validation/commissions";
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

export async function createCommissionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { raw, days } = shiftRaw(formData);
  const parsed = createCommissionSchema.safeParse(raw);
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
  const { data: commissionId, error } = await supabase.rpc("fn_create_commission", {
    p_employee_id: d.employeeId,
    p_destination_name: d.destinationName,
    p_dest_lat: d.destLat,
    p_dest_lng: d.destLng,
    p_radius_m: d.radiusM,
    p_timezone: d.timezone,
    p_starts_on: d.startsOn,
    p_ends_on: d.endsOn,
    ...(d.notes ? { p_notes: d.notes } : {}),
  });
  if (error) return { status: "error", message: commissionErrorMessage(error), values: raw };

  if (shift?.success) {
    const { error: shiftError } = await supabase.rpc("fn_set_commission_shift", {
      p_id: commissionId as string,
      p_start_time: shift.data.startTime,
      p_end_time: shift.data.endTime,
      p_break_minutes: shift.data.breakMinutes,
      p_tolerance_minutes: shift.data.toleranceMinutes,
      p_days: shift.data.days,
    });
    if (shiftError) {
      // La comisión ya existe: se avisa claro (no se reintenta crearla) y se indica cómo completar el turno.
      refresh();
      return {
        status: "success",
        message: `Comisión creada, pero el turno especial NO se aplicó: ${commissionErrorMessage(shiftError)} Ábrela en la lista y usa «Turno especial» para intentarlo de nuevo.`,
      };
    }
    refresh();
    return { status: "success", message: "Comisión creada con turno especial. Desde su fecha de inicio el colaborador registra en el destino." };
  }
  refresh();
  return { status: "success", message: "Comisión creada. Desde su fecha de inicio el colaborador registra en el destino." };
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
