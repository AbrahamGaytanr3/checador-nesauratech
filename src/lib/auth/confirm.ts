import { z } from "zod";
import { safeNextPath } from "@/lib/auth/context";

/**
 * Enlaces de correo con `token_hash` (confirmar correo y recuperar contraseña).
 * A diferencia del flujo con `code` (PKCE), no dependen del navegador donde se pidió el
 * correo: se pueden abrir desde la app de Gmail u otro dispositivo. La verificación ocurre
 * al pulsar el botón de la página `/confirmar` (POST), no al abrir el enlace, para que los
 * escáneres de enlaces de los correos no gasten el token.
 */
export const CONFIRM_TYPES = ["recovery", "email", "signup"] as const;
export type ConfirmType = (typeof CONFIRM_TYPES)[number];

const confirmSchema = z.object({
  token_hash: z.string().regex(/^[A-Za-z0-9_-]{8,200}$/),
  type: z.enum(CONFIRM_TYPES),
  next: z.string().max(200).optional(),
});

export type ConfirmParams = { tokenHash: string; type: ConfirmType; next: string };

/** Destino por defecto según el tipo de enlace. */
export function defaultNextFor(type: ConfirmType): string {
  return type === "recovery" ? "/restablecer" : "/onboarding";
}

export function parseConfirmParams(input: {
  token_hash?: string | null;
  type?: string | null;
  next?: string | null;
}): ConfirmParams | null {
  const parsed = confirmSchema.safeParse({
    token_hash: input.token_hash ?? undefined,
    type: input.type ?? undefined,
    next: input.next ?? undefined,
  });
  if (!parsed.success) return null;
  const { token_hash, type, next } = parsed.data;
  return { tokenHash: token_hash, type, next: safeNextPath(next, defaultNextFor(type)) };
}

export type ConfirmResult = { ok: true; next: string } | { ok: false };

/** Verifica el token con Supabase. `verify` se inyecta para poder probarlo sin red. */
export async function confirmEmailLink(
  input: Parameters<typeof parseConfirmParams>[0],
  verify: (args: { token_hash: string; type: ConfirmType }) => Promise<{ error: unknown }>,
  log: (msg: string, extra?: unknown) => void = (m, e) => console.error(`[auth/confirm] ${m}`, e ?? ""),
): Promise<ConfirmResult> {
  const params = parseConfirmParams(input);
  if (!params) return { ok: false };
  try {
    const { error } = await verify({ token_hash: params.tokenHash, type: params.type });
    if (error) {
      log("verifyOtp falló", error instanceof Error ? error.message : error);
      return { ok: false };
    }
  } catch (e) {
    log("verifyOtp lanzó una excepción", e instanceof Error ? e.message : e);
    return { ok: false };
  }
  return { ok: true, next: params.next };
}
