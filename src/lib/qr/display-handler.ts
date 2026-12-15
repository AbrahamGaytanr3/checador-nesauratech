import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { RateLimitResult } from "@/lib/security/rate-limit";
import type { Database } from "@/lib/supabase/database.types";

type Client = Pick<SupabaseClient<Database>, "auth" | "rpc">;
type Body = { ok: boolean; code: string; message?: string; [k: string]: unknown };
export type DisplayResult = { status: number; body: Body };

/** Nombre de la cookie httpOnly de la tableta (la credencial nunca llega al JavaScript de la página). */
export const DISPLAY_COOKIE = "qr_display";
/** Chrome limita las cookies a 400 días; la tableta se vuelve a vincular solo si se revoca. */
export const DISPLAY_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

const createSchema = z.object({ branchId: z.uuid(), name: z.string().trim().min(2).max(60) });
const revokeSchema = z.object({ displayId: z.uuid() });
const pairSchema = z.object({ code: z.string().min(1).max(40) });

const createdRowSchema = z.object({
  display_id: z.uuid(),
  pairing_code: z.string().regex(/^[2-9A-HJ-NP-Z]{10}$/),
  code_expires_at: z.string().min(1),
});
const pairedRowSchema = z.object({
  device_token: z.string().regex(/^[0-9a-f]{64}$/),
  branch_name: z.string(),
  display_name: z.string(),
});
const issuedRowSchema = z.object({
  qr_id: z.uuid(),
  token: z.string().regex(/^[0-9a-f]{64}$/),
  expires_at: z.string().min(1),
  branch_name: z.string(),
  display_name: z.string(),
  tz: z.string().min(1),
});

const fail = (status: number, code: string, message: string): DisplayResult => ({
  status,
  body: { ok: false, code, message },
});

type RpcError = { code?: string; message?: string };
const forbidden = (e: RpcError) => e.code === "42501" || e.message?.includes("forbidden");

async function requireUser(session: Client): Promise<DisplayResult | null> {
  const { data, error } = await session.auth.getClaims();
  if (error || !data?.claims?.sub) return fail(401, "not_authenticated", "Tu sesión expiró. Inicia sesión de nuevo.");
  return null;
}

/** Admin/supervisor genera el código de vinculación (se muestra UNA vez). */
export async function handleCreateDisplay(session: Client, raw: unknown): Promise<DisplayResult> {
  const parsed = createSchema.safeParse(raw);
  if (!parsed.success) return fail(400, "invalid_request", "Elige la sucursal y escribe un nombre de 2 a 60 caracteres.");
  const denied = await requireUser(session);
  if (denied) return denied;

  const { data, error } = await session.rpc("fn_create_qr_display", {
    p_branch_id: parsed.data.branchId,
    p_name: parsed.data.name,
  });
  if (error) {
    if (forbidden(error)) return fail(403, "forbidden", "No puedes vincular pantallas en esta sucursal o está desactivada.");
    if (error.message?.includes("too_many_displays")) {
      return fail(409, "too_many_displays", "Esta sucursal ya tiene 10 pantallas. Revoca una que no uses.");
    }
    if (error.message?.includes("invalid_name")) return fail(400, "invalid_name", "El nombre debe tener de 2 a 60 caracteres.");
    return fail(503, "server_error", "No se pudo generar el código. Intenta de nuevo.");
  }
  const row = createdRowSchema.safeParse(Array.isArray(data) ? data[0] : data);
  if (!row.success) return fail(502, "bad_response", "Respuesta inesperada del servidor.");
  return {
    status: 200,
    body: {
      ok: true,
      code: "created",
      displayId: row.data.display_id,
      pairingCode: row.data.pairing_code,
      expiresAt: row.data.code_expires_at,
    },
  };
}

/** Revoca una pantalla (o cancela un código sin canjear) y los QR vigentes que emitió. */
export async function handleRevokeDisplay(session: Client, raw: unknown): Promise<DisplayResult> {
  const parsed = revokeSchema.safeParse(raw);
  if (!parsed.success) return fail(400, "invalid_request", "Pantalla inválida.");
  const denied = await requireUser(session);
  if (denied) return denied;
  const { error } = await session.rpc("fn_revoke_qr_display", { p_display_id: parsed.data.displayId });
  if (error) {
    if (forbidden(error)) return fail(403, "forbidden", "No puedes revocar esta pantalla.");
    return fail(503, "server_error", "No se pudo revocar la pantalla. Intenta de nuevo.");
  }
  return { status: 200, body: { ok: true, code: "revoked", message: "Pantalla revocada." } };
}

export type PairDeps = {
  /** Límite de intentos por IP (sin sesión no hay otra llave). */
  rateLimit: (key: string) => RateLimitResult;
  ip: string;
};

/**
 * La tableta canjea el código (sin sesión). Devuelve la credencial APARTE del cuerpo:
 * la ruta la guarda en una cookie httpOnly y nunca la envía a la página.
 */
export async function handlePairDisplay(
  client: Client,
  raw: unknown,
  deps: PairDeps,
): Promise<DisplayResult & { deviceToken?: string }> {
  const parsed = pairSchema.safeParse(raw);
  if (!parsed.success) return fail(400, "invalid_request", "Escribe el código de vinculación.");
  const limit = deps.rateLimit(deps.ip);
  if (!limit.allowed) {
    const minutes = Math.max(1, Math.ceil(limit.retryAfterMs / 60_000));
    return fail(429, "rate_limited", `Demasiados intentos. Espera ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`);
  }
  const { data, error } = await client.rpc("fn_pair_qr_display", { p_code: parsed.data.code });
  if (error) {
    if (error.message?.includes("invalid_code")) {
      return fail(400, "invalid_code", "El código no es válido, ya se usó o venció. Pide uno nuevo en el panel.");
    }
    return fail(503, "server_error", "No se pudo vincular. Intenta de nuevo.");
  }
  const row = pairedRowSchema.safeParse(Array.isArray(data) ? data[0] : data);
  if (!row.success) return fail(502, "bad_response", "Respuesta inesperada del servidor.");
  return {
    status: 200,
    body: { ok: true, code: "paired", branchName: row.data.branch_name, displayName: row.data.display_name },
    deviceToken: row.data.device_token,
  };
}

/**
 * La tableta pide un QR con su credencial. `clearCookie` indica que la credencial ya no sirve
 * (revocada o desconocida): la ruta borra la cookie y la pantalla vuelve a pedir un código.
 */
export async function handleDisplayIssue(
  client: Client,
  deviceToken: string | undefined,
  now: () => Date = () => new Date(),
): Promise<DisplayResult & { clearCookie?: boolean }> {
  if (!deviceToken) return fail(401, "not_paired", "Esta pantalla aún no está vinculada.");
  const { data, error } = await client.rpc("fn_display_issue_qr", { p_device_token: deviceToken });
  if (error) {
    if (error.message?.includes("invalid_device")) {
      return { ...fail(401, "device_revoked", "Esta pantalla ya no está vinculada. Pide un código nuevo en el panel."), clearCookie: true };
    }
    if (forbidden(error)) return fail(403, "branch_inactive", "La sucursal o la empresa están desactivadas.");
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
      branchName: row.data.branch_name,
      displayName: row.data.display_name,
      timezone: row.data.tz,
    },
  };
}
