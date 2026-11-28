import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/context";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Destino de los enlaces de correo (confirmación, invitación, recuperación).
 * Intercambia el código por una sesión y redirige solo a rutas internas.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"), "/onboarding");

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
    console.error("[auth/callback]", error.code, error.message);
  }

  return NextResponse.redirect(new URL("/login?motivo=enlace", origin));
}
