"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import type { FormState } from "@/lib/auth/actions";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrors, formToObject } from "@/lib/validation/auth";
import {
  cancelCommissionSchema,
  createCommissionSchema,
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

export async function createCommissionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = createCommissionSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const guard = await requireManagerContext();
  if (!guard.ok) return guard.denied;

  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { error } = await supabase.rpc("fn_create_commission", {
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
