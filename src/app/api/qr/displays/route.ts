import type { NextRequest } from "next/server";
import { readJson, respond } from "@/lib/http/json";
import { handleCreateDisplay } from "@/lib/qr/display-handler";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** POST /api/qr/displays — { branchId, name } → { displayId, pairingCode, expiresAt }. Solo admin/supervisor con alcance. */
export async function POST(request: NextRequest) {
  const { body, error } = await readJson(request);
  if (error) return error;
  return respond(await handleCreateDisplay(await createSupabaseServerClient(), body));
}
