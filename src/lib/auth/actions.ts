"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createRateLimiter, RATE_LIMITS, retryMessage } from "@/lib/security/rate-limit";
import {
  companyLegalSchema,
  companySettingsSchema,
  fieldErrors,
  formToObject,
  loginSchema,
  onboardingSchema,
  profileNameSchema,
  recoverSchema,
  resetPasswordSchema,
  type FieldErrors,
} from "@/lib/validation/auth";
import { destinationFor, loadSessionContext, safeNextPath } from "./context";
import { getSessionContext } from "./session";
import { mapCreateCompanyError } from "./errors";

export type FormState = {
  status: "idle" | "error" | "success" | "check-email";
  message?: string;
  errors?: FieldErrors;
  /** Valores a conservar en el formulario tras un error (nunca contraseñas). */
  values?: Record<string, string>;
};

const loginLimiter = createRateLimiter(RATE_LIMITS.login);
const recoverLimiter = createRateLimiter(RATE_LIMITS.recover);

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "desconocida";
}

function withoutSecrets(raw: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(raw).filter(([k]) => k !== "password" && k !== "confirm"),
  );
}

const GENERIC_ERROR = "No pudimos completar la operación. Intenta de nuevo en un momento.";

// ───────────────────────── Iniciar sesión ─────────────────────────
export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), values: withoutSecrets(raw) };
  }

  const limit = loginLimiter(`${await clientIp()}|${parsed.data.email}`);
  if (!limit.allowed) {
    return {
      status: "error",
      message: retryMessage(limit.retryAfterMs),
      values: withoutSecrets(raw),
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // Mensaje genérico: no revela si el correo existe.
    const message =
      error.code === "email_not_confirmed"
        ? "Confirma tu correo antes de entrar. Revisa tu bandeja (y la carpeta de spam)."
        : error.status === 429
          ? "Demasiados intentos. Espera unos minutos e intenta de nuevo."
          : "Correo o contraseña incorrectos.";
    return { status: "error", message, values: withoutSecrets(raw) };
  }

  const ctx = await loadSessionContext(supabase);
  redirect(safeNextPath(raw.next, destinationFor(ctx)));
}

// El registro público de empresas está cerrado (12-dic-2026): NesAura Tech invita al administrador
// y este crea su empresa en /onboarding. Para reabrirlo, recuperar `signupAction` del historial de git
// (commit anterior a "Cierra el registro público") y reactivar el registro en Supabase Auth.

// ───────────────────────── Alta de empresa (onboarding) ─────────────────────────
export async function createCompanyAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = onboardingSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  }

  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (ctx.company) redirect(destinationFor(ctx));

  const supabase = await createSupabaseServerClient();
  // El nombre del administrador se guarda en su perfil (antes tomaba la parte del correo).
  const { error: nameError } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName })
    .eq("id", ctx.userId);
  if (nameError) console.error("[onboarding:name]", nameError.code, nameError.message);

  const { error } = await supabase.rpc("fn_create_company", {
    p_name: parsed.data.companyName,
    p_branch_name: parsed.data.branchName,
    p_timezone: parsed.data.timezone,
  });
  if (error) {
    const mapped = mapCreateCompanyError(error);
    if (mapped.kind === "already_has_company") redirect("/panel");
    return { status: "error", message: mapped.message, errors: mapped.errors, values: raw };
  }
  redirect("/panel");
}

// ───────────────────────── Recuperar contraseña ─────────────────────────
export async function recoverAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = recoverSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  }

  const limit = recoverLimiter(`${await clientIp()}|${parsed.data.email}`);
  if (!limit.allowed) {
    return { status: "error", message: retryMessage(limit.retryAfterMs), values: raw };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${getPublicEnv().NEXT_PUBLIC_APP_URL}/auth/callback?next=/restablecer`,
  });
  if (error && error.status !== 429) {
    console.error("[recover]", error.code, error.message);
  }
  // Siempre la misma respuesta: no revela si el correo tiene cuenta.
  return {
    status: "success",
    message:
      "Si el correo tiene una cuenta, te enviamos un enlace para crear una nueva contraseña. Revisa también spam.",
  };
}

// ───────────────────────── Nueva contraseña ─────────────────────────
export async function resetPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) {
    return {
      status: "error",
      message: "El enlace expiró o ya se usó. Solicita uno nuevo en “¿Olvidaste tu contraseña?”.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return {
        status: "error",
        errors: { password: "Usa una contraseña distinta a la anterior." },
      };
    }
    if (error.code === "weak_password") {
      return { status: "error", errors: { password: "Esa contraseña es muy débil. Usa otra." } };
    }
    console.error("[reset]", error.code, error.message);
    return { status: "error", message: GENERIC_ERROR };
  }

  const ctx = await loadSessionContext(supabase);
  redirect(destinationFor(ctx));
}

// ───────────────────────── Configuración de empresa ─────────────────────────
export async function updateCompanyAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = companySettingsSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  }

  const ctx = await getSessionContext();
  if (!ctx?.company) redirect("/login");
  if (!ctx.isAdmin) {
    return { status: "error", message: "Solo un administrador puede cambiar estos datos." };
  }

  const supabase = await createSupabaseServerClient();
  // RLS (companies_update) es la protección real: solo admin de esa empresa.
  const { data, error } = await supabase
    .from("companies")
    .update({
      name: parsed.data.name,
      legal_name: parsed.data.legalName,
      timezone_default: parsed.data.timezone,
    })
    .eq("id", ctx.company.id)
    .select("id");

  if (error) {
    if (error.code === "22023") {
      return { status: "error", errors: { timezone: "Zona horaria inválida." }, values: raw };
    }
    console.error("[company]", error.code, error.message);
    return { status: "error", message: GENERIC_ERROR, values: raw };
  }
  if (!data || data.length === 0) {
    return {
      status: "error",
      message: "No tienes permiso para cambiar esta empresa.",
      values: raw,
    };
  }

  refresh();
  return { status: "success", message: "Cambios guardados.", values: raw };
}

// ───────────────────────── Mi nombre (perfil) ─────────────────────────
export async function updateProfileNameAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = profileNameSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  }

  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");

  const supabase = await createSupabaseServerClient();
  // RLS (profiles_update_self): solo la propia fila, y solo la columna full_name.
  const { data, error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName })
    .eq("id", ctx.userId)
    .select("id");
  if (error || !data || data.length === 0) {
    if (error) console.error("[profile:name]", error.code, error.message);
    return { status: "error", message: GENERIC_ERROR, values: raw };
  }

  refresh();
  return { status: "success", message: "Nombre guardado.", values: raw };
}

// ───────────────────────── Cerrar sesión ─────────────────────────
export async function logoutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function updateCompanyLegalAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = companyLegalSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  const ctx = await getSessionContext();
  if (!ctx?.company) redirect("/login");
  if (!ctx.isAdmin) return { status: "error", message: "Solo un administrador puede cambiar estos datos." };

  const supabase = await createSupabaseServerClient();
  // RLS (companies_update): solo admin de esa empresa.
  const { data, error } = await supabase
    .from("companies")
    .update({
      tax_id: parsed.data.taxId,
      employer_registration: parsed.data.employerRegistration,
    })
    .eq("id", ctx.company.id)
    .select("id");
  if (error) {
    if (error.code === "23514") {
      return { status: "error", errors: { employerRegistration: "El registro patronal debe tener entre 5 y 40 caracteres." }, values: raw };
    }
    return { status: "error", message: "No se pudieron guardar los datos legales. Intenta de nuevo.", values: raw };
  }
  if (!data?.length) return { status: "error", message: "No se pudieron guardar los datos legales.", values: raw };
  refresh();
  return { status: "success", message: "Datos legales guardados.", values: raw };
}
