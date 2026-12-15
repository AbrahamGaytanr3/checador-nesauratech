import { NextResponse, type NextRequest } from "next/server";
import { rejectForeignOrigin } from "@/lib/http/json";
import { DISPLAY_COOKIE, handleDisplayIssue } from "@/lib/qr/display-handler";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * POST /api/qr/display/issue — sin cuerpo: usa la credencial de la cookie httpOnly de la tableta.
 * Devuelve { token, qrId, expiresAt, serverNow, branchName, displayName, timezone }.
 */
export async function POST(request: NextRequest) {
  const foreign = rejectForeignOrigin(request);
  if (foreign) return foreign;
  const { status, body, clearCookie } = await handleDisplayIssue(
    await createSupabaseServerClient(),
    request.cookies.get(DISPLAY_COOKIE)?.value,
  );
  const response = NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (clearCookie) response.cookies.delete({ name: DISPLAY_COOKIE, path: "/api/qr/display" });
  return response;
}
