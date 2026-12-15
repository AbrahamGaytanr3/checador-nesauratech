import { NextResponse, type NextRequest } from "next/server";
import { readJson } from "@/lib/http/json";
import { DISPLAY_COOKIE, DISPLAY_COOKIE_MAX_AGE, handlePairDisplay } from "@/lib/qr/display-handler";
import { createRateLimiter, RATE_LIMITS } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const limiter = createRateLimiter(RATE_LIMITS.qrPair);

/**
 * POST /api/qr/display/pair — { code }. La tableta no tiene sesión: canjea el código de un solo uso
 * y la credencial queda en una cookie httpOnly (el cuerpo de la respuesta nunca la incluye).
 */
export async function POST(request: NextRequest) {
  const { body, error } = await readJson(request);
  if (error) return error;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "desconocida";
  const { status, body: payload, deviceToken } = await handlePairDisplay(await createSupabaseServerClient(), body, {
    rateLimit: limiter,
    ip,
  });
  const response = NextResponse.json(payload, { status, headers: { "Cache-Control": "no-store" } });
  if (deviceToken) {
    response.cookies.set(DISPLAY_COOKIE, deviceToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/api/qr/display",
      maxAge: DISPLAY_COOKIE_MAX_AGE,
    });
  }
  return response;
}
