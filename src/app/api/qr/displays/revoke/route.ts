import type { NextRequest } from "next/server";
import { readJson, respond } from "@/lib/http/json";
import { handleRevokeDisplay } from "@/lib/qr/display-handler";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** POST /api/qr/displays/revoke — { displayId }. Solo admin/supervisor con alcance. */
export async function POST(request: NextRequest) {
  const { body, error } = await readJson(request);
  if (error) return error;
  return respond(await handleRevokeDisplay(await createSupabaseServerClient(), body));
}
