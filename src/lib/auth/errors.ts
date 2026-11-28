import type { FieldErrors } from "@/lib/validation/auth";

type PgLikeError = { code?: string | null; message?: string | null };

export type CreateCompanyErrorResult =
  | { kind: "already_has_company"; message: string; errors?: undefined }
  | { kind: "invalid_timezone"; message: string; errors: FieldErrors }
  | { kind: "not_authenticated"; message: string; errors?: undefined }
  | { kind: "unknown"; message: string; errors?: undefined };

/** Traduce los errores de fn_create_company (códigos SQLSTATE) a mensajes en español. */
export function mapCreateCompanyError(error: PgLikeError): CreateCompanyErrorResult {
  const code = error.code ?? "";
  const msg = error.message ?? "";
  if (code === "23505" && msg.includes("user_already_has_company")) {
    return { kind: "already_has_company", message: "Tu cuenta ya tiene una empresa registrada." };
  }
  if (code === "22023" || /time ?zone/i.test(msg)) {
    return {
      kind: "invalid_timezone",
      message: "Revisa la zona horaria.",
      errors: { timezone: "Zona horaria inválida." },
    };
  }
  if (code === "28000") {
    return { kind: "not_authenticated", message: "Tu sesión expiró. Inicia sesión de nuevo." };
  }
  return {
    kind: "unknown",
    message: "No pudimos registrar la empresa. Intenta de nuevo en un momento.",
  };
}
