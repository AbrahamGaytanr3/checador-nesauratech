import type { NextRequest } from "next/server";
import { handleRevokeQr } from "@/lib/qr/handler";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readJson, respond } from "@/lib/http/json";

/** POST /api/qr/revoke — { qrId }. Solo admin/supervisor con alcance sobre la sucursal del código. */
export async function POST(request: NextRequest) {
  const { body, error } = await readJson(request);
  if (error) return error;
  return respond(await handleRevokeQr(await createSupabaseServerClient(), body));
}
