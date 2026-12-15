import type { NextRequest } from "next/server";
import { createThrottle, handleGeocode, type CacheEntry } from "@/lib/geocode/handler";
import { createRateLimiter } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readJson, respond } from "@/lib/http/json";

// Límites en memoria por instancia (ver rate-limit.ts). Nominatim: máx. 1 solicitud por segundo (se encolan).
const userLimit = createRateLimiter({ limit: 20, windowMs: 60_000 });
const throttle = createThrottle(1_100);
const cache = new Map<string, CacheEntry>();

/** POST /api/geocode — { query } → { results: [{ label, lat, lng }] }. Solo admin/supervisor. */
export async function POST(request: NextRequest) {
  const { body, error } = await readJson(request);
  if (error) return error;
  return respond(await handleGeocode(await createSupabaseServerClient(), body, { userLimit, throttle, cache }));
}
