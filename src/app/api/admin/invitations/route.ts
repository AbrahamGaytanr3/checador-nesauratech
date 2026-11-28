import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { handleInvitation } from "@/lib/team/invitations";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * POST /api/admin/invitations — invita o reenvía la invitación a un colaborador.
 * Cuerpo: { employeeId, role, scopeBranchId? }. Solo administradores de la empresa.
 */
export async function POST(request: NextRequest) {
  // Defensa CSRF: solo peticiones del mismo origen.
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
      { ok: false, code: "invalid_body", message: "Cuerpo JSON inválido." },
      { status: 400 },
    );
  }

  const { status, body: payload } = await handleInvitation(
    {
      session: await createSupabaseServerClient(),
      getAdmin: createSupabaseAdminClient,
      appUrl: getPublicEnv().NEXT_PUBLIC_APP_URL,
    },
    body,
  );
  return NextResponse.json(payload, { status });
}
