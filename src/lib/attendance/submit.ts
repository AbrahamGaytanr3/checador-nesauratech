import type { RegisterRequest } from "./request";
import {
  parseRegisterAttendanceResponse,
  type RegisterAttendanceResponse,
} from "./schemas";

type Accepted = Extract<RegisterAttendanceResponse, { ok: true }>;

export type SubmitOutcome =
  | { kind: "ok"; data: Accepted }
  | { kind: "rejected"; code: string; message: string }
  | { kind: "network_error"; message: string };

export const NETWORK_ERROR_MESSAGE =
  "No se pudo confirmar el registro. Revisa tu conexión y pulsa Reintentar: no se duplicará.";

/**
 * Envía el registro a /api/attendance. Solo `kind: "ok"` significa que el servidor guardó
 * el movimiento. Errores de red, tiempo agotado, 429 y 5xx son reintentables con la misma llave.
 */
export async function submitAttendance(
  payload: RegisterRequest,
  { fetchFn = fetch, timeoutMs = 20_000 }: { fetchFn?: typeof fetch; timeoutMs?: number } = {},
): Promise<SubmitOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchFn("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch {
    return { kind: "network_error", message: NETWORK_ERROR_MESSAGE };
  } finally {
    clearTimeout(timer);
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { kind: "network_error", message: NETWORK_ERROR_MESSAGE };
  }

  if (res.status === 429 || res.status >= 500) {
    const message =
      typeof (body as { message?: unknown })?.message === "string"
        ? (body as { message: string }).message
        : NETWORK_ERROR_MESSAGE;
    return { kind: "network_error", message };
  }

  const parsed = parseRegisterAttendanceResponse(body);
  if (parsed.success) {
    return parsed.data.ok
      ? { kind: "ok", data: parsed.data }
      : { kind: "rejected", code: parsed.data.code, message: parsed.data.message };
  }
  // Errores propios del handler (400/401/403) con {ok:false, code, message}.
  const b = body as { ok?: unknown; code?: unknown; message?: unknown };
  if (b?.ok === false && typeof b.code === "string" && typeof b.message === "string") {
    return { kind: "rejected", code: b.code, message: b.message };
  }
  return { kind: "network_error", message: parsed.error };
}
