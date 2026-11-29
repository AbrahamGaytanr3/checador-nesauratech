import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { RateLimitResult } from "@/lib/security/rate-limit";
import { httpStatusFor, registerRequestSchema } from "./request";
import { parseRegisterAttendanceResponse, type RegisterAttendanceResponse } from "./schemas";

type ErrorBody = { ok: false; code: string; message: string };
export type RegisterResult = { status: number; body: RegisterAttendanceResponse | ErrorBody };

export type RegisterDeps = {
  /** Cliente con la sesión del usuario (nunca service role): RLS y auth.uid() aplican. */
  session: Pick<SupabaseClient<Database>, "auth" | "rpc">;
  rateLimit: (key: string) => RateLimitResult;
  log?: (message: string, detail?: unknown) => void;
};

const fail = (status: number, code: string, message: string): RegisterResult => ({
  status,
  body: { ok: false, code, message },
});

/**
 * Lógica de POST /api/attendance, separada del route handler para probarla.
 * El servidor (fn_register_attendance) decide si el registro es válido y pone la hora oficial.
 */
export async function handleRegister(deps: RegisterDeps, raw: unknown): Promise<RegisterResult> {
  const parsed = registerRequestSchema.safeParse(raw);
  if (!parsed.success) return fail(400, "invalid_request", "Solicitud inválida.");

  const { data: claims, error: claimsError } = await deps.session.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (claimsError || !userId) {
    return fail(401, "not_authenticated", "Tu sesión expiró. Inicia sesión de nuevo para registrar.");
  }

  const limit = deps.rateLimit(userId);
  if (!limit.allowed) {
    const seconds = Math.max(1, Math.ceil(limit.retryAfterMs / 1000));
    return fail(429, "rate_limited", `Demasiados intentos seguidos. Espera ${seconds} s e intenta de nuevo.`);
  }

  const d = parsed.data;
  const { data, error } = await deps.session.rpc("fn_register_attendance", {
    p_event_type: d.eventType,
    p_idempotency_key: d.idempotencyKey,
    ...(d.latitude !== undefined ? { p_latitude: d.latitude } : {}),
    ...(d.longitude !== undefined ? { p_longitude: d.longitude } : {}),
    ...(d.accuracyM !== undefined ? { p_accuracy_m: d.accuracyM } : {}),
    ...(d.qrToken !== undefined ? { p_qr_token: d.qrToken } : {}),
  });
  if (error) {
    deps.log?.("fn_register_attendance falló", error);
    return fail(503, "server_error", "No se pudo confirmar el registro. Intenta de nuevo.");
  }

  const result = parseRegisterAttendanceResponse(data);
  if (!result.success) {
    deps.log?.("Respuesta inesperada de fn_register_attendance", data);
    return fail(502, "bad_response", result.error);
  }
  return { status: httpStatusFor(result.data.code), body: result.data };
}
