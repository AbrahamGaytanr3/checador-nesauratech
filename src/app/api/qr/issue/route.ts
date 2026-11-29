import type { NextRequest } from "next/server";
import { handleIssueQr } from "@/lib/qr/handler";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readJson, respond } from "@/lib/http/json";

/** POST /api/qr/issue — { branchId } → { token, qrId, expiresAt, serverNow }. Solo admin/supervisor con alcance. */
export async function POST(request: NextRequest) {
  const { body, error } = await readJson(request);
  if (error) return error;
  return respond(await handleIssueQr(await createSupabaseServerClient(), body));
}
