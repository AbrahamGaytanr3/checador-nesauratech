import { NextResponse, type NextRequest } from "next/server";
import { handleRegister } from "@/lib/attendance/handler";
import { createRateLimiter, RATE_LIMITS } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const limiter = createRateLimiter(RATE_LIMITS.attendance);

/**
 * POST /api/attendance — registra entrada, descanso o salida del colaborador autenticado.
 * Cuerpo: { eventType, idempotencyKey, latitude?, longitude?, accuracyM?, qrToken? }.
 * Usa la sesión del usuario (no service role); la validación la hace fn_register_attendance.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json(
      { ok: false, code: "forbidden", message: "Origen no permitido." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, code: "invalid_request", message: "Solicitud inválida." },
      { status: 400 },
    );
  }

  const { status, body: payload } = await handleRegister(
    {
      session: await createSupabaseServerClient(),
      rateLimit: limiter,
      log: (message, detail) => console.error(`[attendance] ${message}`, detail),
    },
    body,
  );
  return NextResponse.json(payload, { status, headers: { "Cache-Control": "no-store" } });
}
