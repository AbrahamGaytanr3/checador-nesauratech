import { NextResponse, type NextRequest } from "next/server";
import { confirmEmailLink } from "@/lib/auth/confirm";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Verifica el `token_hash` de un enlace de correo (confirmar o recuperar) y crea la sesión.
 * Solo acepta POST: lo envía el botón de `/confirmar`, así un escáner de enlaces que abre el
 * correo con GET no gasta el token. Redirige solo a rutas internas.
 */
export async function POST(request: NextRequest) {
  const { origin } = request.nextUrl;
  const form = await request.formData();
  const field = (name: string) => {
    const v = form.get(name);
    return typeof v === "string" ? v : null;
  };

  const supabase = await createSupabaseServerClient();
  const result = await confirmEmailLink(
    { token_hash: field("token_hash"), type: field("type"), next: field("next") },
    ({ token_hash, type }) => supabase.auth.verifyOtp({ token_hash, type }),
  );

  const target = result.ok ? result.next : "/login?motivo=enlace";
  // 303: el navegador sigue con GET tras el POST.
  return NextResponse.redirect(new URL(target, origin), 303);
}
