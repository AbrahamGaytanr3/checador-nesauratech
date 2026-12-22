import { z } from "zod";

/** Zonas horarias de México que ofrece la interfaz. La BD valida cualquier zona IANA. */
export const MEXICO_TIMEZONES = [
  { value: "America/Mexico_City", label: "Centro (Ciudad de México, Guadalajara, León)" },
  { value: "America/Monterrey", label: "Centro (Monterrey)" },
  { value: "America/Merida", label: "Centro (Mérida)" },
  { value: "America/Cancun", label: "Sureste (Cancún, Quintana Roo)" },
  { value: "America/Chihuahua", label: "Centro (Chihuahua)" },
  { value: "America/Ciudad_Juarez", label: "Montaña (Ciudad Juárez)" },
  { value: "America/Mazatlan", label: "Pacífico (Mazatlán, Culiacán, La Paz)" },
  { value: "America/Hermosillo", label: "Pacífico sin horario de verano (Hermosillo)" },
  { value: "America/Tijuana", label: "Noroeste (Tijuana, Mexicali)" },
] as const;

export const DEFAULT_TIMEZONE = "America/Mexico_City";

const email = z
  .string({ error: "Escribe tu correo." })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Escribe un correo válido." }));

/** Mínimo 10 caracteres (Doc 04). Máximo 72 por el límite de bcrypt en Supabase Auth. */
export const newPasswordSchema = z
  .string({ error: "Escribe una contraseña." })
  .min(10, { error: "La contraseña debe tener al menos 10 caracteres." })
  .max(72, { error: "La contraseña no puede tener más de 72 caracteres." });

const trimmed = (label: string, min: number, max: number) =>
  z
    .string({ error: `Escribe ${label}.` })
    .trim()
    .min(min, { error: `Escribe ${label} (mínimo ${min} caracteres).` })
    .max(max, { error: `${label[0]?.toUpperCase()}${label.slice(1)}: máximo ${max} caracteres.` });

const timezone = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z_]+(\/[A-Za-z_+-]+){1,2}$/, { error: "Zona horaria inválida." });

export const loginSchema = z.object({
  email,
  password: z
    .string({ error: "Escribe tu contraseña." })
    .min(1, { error: "Escribe tu contraseña." }),
});

export const signupSchema = z.object({
  fullName: trimmed("tu nombre", 2, 160),
  email,
  password: newPasswordSchema,
  companyName: trimmed("el nombre de la empresa", 2, 120),
  branchName: trimmed("el nombre de la primera sucursal", 2, 120),
  timezone,
  acceptTerms: z.literal("on", {
    error: "Debes aceptar el aviso de privacidad y los términos.",
  }),
});

export const recoverSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({
    password: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, {
    path: ["confirm"],
    error: "Las contraseñas no coinciden.",
  });

export const onboardingSchema = z.object({
  fullName: trimmed("tu nombre", 2, 160),
  companyName: trimmed("el nombre de la empresa", 2, 120),
  branchName: trimmed("el nombre de la primera sucursal", 2, 120),
  timezone,
});

export const profileNameSchema = z.object({
  fullName: trimmed("tu nombre", 2, 160),
});

export const companySettingsSchema = z.object({
  name: trimmed("el nombre comercial", 2, 120),
  legalName: z
    .string()
    .trim()
    .max(200, { error: "Razón social: máximo 200 caracteres." })
    .transform((v) => (v === "" ? null : v)),
  timezone,
});

/** Errores por campo para mostrarlos junto a cada control. */
export type FieldErrors = Partial<Record<string, string>>;

export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

/** Lee un FormData como objeto plano de strings (los checkbox no marcados no vienen). */
export function formToObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

/** Datos legales para el registro de jornada. RFC de persona moral (12) o física (13); la base los guarda tal cual. */
const RFC_RE = /^[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}$/;
export const companyLegalSchema = z.object({
  taxId: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v === null || RFC_RE.test(v), { error: "El RFC no tiene un formato válido (12 o 13 caracteres)." }),
  employerRegistration: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v === null || (v.length >= 5 && v.length <= 40), { error: "El registro patronal debe tener entre 5 y 40 caracteres." }),
});
