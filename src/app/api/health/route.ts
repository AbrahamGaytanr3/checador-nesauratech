import { NextResponse } from "next/server";
import { checkHealth } from "@/lib/health/check";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store, max-age=0" };

async function handle() {
  const { httpStatus, body } = await checkHealth({
    // Verifica base y llave de servicio sin leer datos: solo cuenta filas con `head`.
    pingDatabase: async () => {
      const { error } = await createSupabaseAdminClient()
        .from("companies")
        .select("id", { head: true, count: "exact" })
        .limit(1);
      return { error };
    },
  });
  return NextResponse.json(body, { status: httpStatus, headers: HEADERS });
}

/** GET /api/health — para monitores de disponibilidad. Público y sin datos sensibles. */
export async function GET() {
  return handle();
}

export async function HEAD() {
  const res = await handle();
  return new NextResponse(null, { status: res.status, headers: HEADERS });
}
