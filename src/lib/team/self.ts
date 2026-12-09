"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/auth/actions";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrors, formToObject } from "@/lib/validation/auth";

const selfSchema = z.object({
  employeeCode: z
    .string({ error: "Escribe tu número de empleado." })
    .trim()
    .min(1, { error: "Escribe tu número de empleado." })
    .max(40, { error: "Máximo 40 caracteres." }),
  branchId: z.union([z.uuid(), z.literal("")]).optional(),
});

const MESSAGES: Record<string, string> = {
  not_authenticated: "Tu sesión expiró. Inicia sesión de nuevo.",
  forbidden: "Solo un administrador o supervisor puede registrarse como colaborador.",
  already_employee: "Tu cuenta ya tiene un registro de colaborador.",
  invalid_code: "El número de empleado debe tener entre 1 y 40 caracteres.",
  branch_required: "Elige la sucursal donde registrarás tu asistencia.",
  invalid_branch: "Esa sucursal no está disponible para tu cuenta.",
  name_required: "Completa tu nombre antes de registrarte como colaborador.",
  employee_limit_reached: "Llegaste al límite de colaboradores con cuenta de tu plan.",
  code_taken: "Ya existe un colaborador con ese número de empleado.",
};

/** Admin o supervisor se da de alta como colaborador de su propia empresa (sin cambiar su rol). */
export async function registerSelfAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = selfSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (!ctx.company || !ctx.canManage) {
    return { status: "error", message: MESSAGES.forbidden, values: raw };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fn_register_self_as_employee", {
    p_employee_code: parsed.data.employeeCode,
    ...(parsed.data.branchId ? { p_branch_id: parsed.data.branchId } : {}),
  });
  if (error) {
    const known = Object.keys(MESSAGES).find((k) => (error.message ?? "").includes(k));
    return {
      status: "error",
      message: known ? MESSAGES[known] : "No pudimos completar el registro. Intenta de nuevo en un momento.",
      values: raw,
    };
  }
  redirect("/inicio");
}
