import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";

type Session = Pick<SupabaseClient<Database>, "auth" | "rpc">;
type Body = { ok: boolean; code: string; message?: string; [k: string]: unknown };
export type QrResult = { status: number; body: Body };

const issueSchema = z.object({ branchId: z.uuid() });
const revokeSchema = z.object({ qrId: z.uuid() });

const issuedRowSchema = z.object({
  qr_id: z.uuid(),
  token: z.string().regex(/^[0-9a-f]{64}$/),
  expires_at: z.string().min(1),
});

const fail = (status: number, code: string, message: string): QrResult => ({
  status,
  body: { ok: false, code, message },
});

async function requireUser(session: Session): Promise<QrResult | null> {
  const { data, error } = await session.auth.getClaims();
  if (error || !data?.claims?.sub) return fail(401, "not_authenticated", "Tu sesión expiró. Inicia sesión de nuevo.");
  return null;
}

function forbidden(error: { code?: string; message?: string }) {
  return error.code === "42501" || error.message?.includes("forbidden");
}

/**
 * Emite un QR nuevo para la sucursal (fn_issue_qr valida rol y alcance en la BD).
 * Devuelve el token (contenido del QR), su vencimiento y la hora del servidor para
 * que la pantalla calcule la cuenta regresiva sin depender del reloj del equipo.
 */
export async function handleIssueQr(session: Session, raw: unknown, now: () => Date = () => new Date()): Promise<QrResult> {
  const parsed = issueSchema.safeParse(raw);
  if (!parsed.success) return fail(400, "invalid_request", "Sucursal inválida.");
  const denied = await requireUser(session);
  if (denied) return denied;

  const { data, error } = await session.rpc("fn_issue_qr", { p_branch_id: parsed.data.branchId });
  if (error) {
    if (forbidden(error)) {
      return fail(403, "forbidden", "No puedes generar códigos para esta sucursal o está desactivada.");
    }
    return fail(503, "server_error", "No se pudo generar el código. Reintentando…");
  }
  const row = issuedRowSchema.safeParse(Array.isArray(data) ? data[0] : data);
  if (!row.success) return fail(502, "bad_response", "Respuesta inesperada del servidor.");
  return {
    status: 200,
    body: {
      ok: true,
      code: "issued",
      qrId: row.data.qr_id,
      token: row.data.token,
      expiresAt: row.data.expires_at,
      serverNow: now().toISOString(),
    },
  };
}

export async function handleRevokeQr(session: Session, raw: unknown): Promise<QrResult> {
  const parsed = revokeSchema.safeParse(raw);
  if (!parsed.success) return fail(400, "invalid_request", "Código inválido.");
  const denied = await requireUser(session);
  if (denied) return denied;
  const { error } = await session.rpc("fn_revoke_qr", { p_qr_id: parsed.data.qrId });
  if (error) {
    if (forbidden(error)) return fail(403, "forbidden", "No puedes revocar este código.");
    return fail(503, "server_error", "No se pudo revocar el código. Intenta de nuevo.");
  }
  return { status: 200, body: { ok: true, code: "revoked", message: "Código revocado." } };
}

/**
 * Cada cuánto se renueva el QR: el valor configurado, pero siempre antes de que venza
 * (deja al menos 10 s o un 25 % de margen para que el colaborador termine de escanear).
 */
export function refreshDelayMs(configuredSeconds: number, ttlMs: number): number {
  const margin = Math.max(10_000, ttlMs * 0.25);
  return Math.max(5_000, Math.min(configuredSeconds * 1000, ttlMs - margin));
}
