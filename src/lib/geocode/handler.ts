import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";
import type { RateLimitResult } from "@/lib/security/rate-limit";

type Session = Pick<SupabaseClient<Database>, "auth" | "from">;
type Body = { ok: boolean; code: string; message?: string; [k: string]: unknown };
export type GeocodeResult = { status: number; body: Body };
export type GeocodeHit = { label: string; lat: string; lng: string };

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
/** La política de uso de Nominatim exige identificar la aplicación y un contacto. */
const USER_AGENT = "ChecadorDigital-NesAuraTech/1.0 (soporte_nesauratech@gmail.com)";
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 200;

const querySchema = z.object({ query: z.string().trim().min(3).max(150) });

const nominatimSchema = z.array(
  z.object({ lat: z.string(), lon: z.string(), display_name: z.string() }),
);

export type GeocodeDeps = {
  fetcher?: typeof fetch;
  /** Por usuario (evita abuso desde una cuenta). */
  userLimit: (key: string) => RateLimitResult;
  /** Global de la instancia: Nominatim permite como máximo 1 solicitud por segundo. */
  globalLimit: (key: string) => RateLimitResult;
  cache?: Map<string, { at: number; hits: GeocodeHit[] }>;
  now?: () => number;
};

const fail = (status: number, code: string, message: string): GeocodeResult => ({
  status,
  body: { ok: false, code, message },
});

/** Solo administradores y supervisores configuran comisiones: evita usar la ruta como proxy abierto. */
async function requireManager(session: Session): Promise<GeocodeResult | null> {
  const { data, error } = await session.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) return fail(401, "not_authenticated", "Tu sesión expiró. Inicia sesión de nuevo.");
  const { data: roles, error: rolesError } = await session
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["admin", "supervisor"])
    .limit(1);
  if (rolesError) return fail(503, "server_error", "No se pudo verificar tu permiso. Intenta de nuevo.");
  if (!roles?.length) return fail(403, "forbidden", "No tienes permiso para buscar direcciones.");
  return null;
}

/** Busca una dirección o lugar en OpenStreetMap (Nominatim), limitado a México. */
export async function handleGeocode(session: Session, raw: unknown, deps: GeocodeDeps): Promise<GeocodeResult> {
  const parsed = querySchema.safeParse(raw);
  if (!parsed.success) return fail(400, "invalid_request", "Escribe al menos 3 letras de la dirección o lugar.");
  const denied = await requireManager(session);
  if (denied) return denied;

  const now = deps.now ?? Date.now;
  const cache = deps.cache ?? new Map<string, { at: number; hits: GeocodeHit[] }>();
  const key = parsed.data.query.toLowerCase().replace(/\s+/g, " ");
  const cached = cache.get(key);
  if (cached && now() - cached.at < CACHE_TTL_MS) {
    return { status: 200, body: { ok: true, code: "found", results: cached.hits } };
  }

  const { data: claims } = await session.auth.getClaims();
  const userId = String(claims?.claims?.sub ?? "");
  const mine = deps.userLimit(userId);
  if (!mine.allowed) return fail(429, "rate_limited", "Demasiadas búsquedas. Espera un momento e intenta de nuevo.");
  const global = deps.globalLimit("nominatim");
  if (!global.allowed) return fail(429, "busy", "El buscador está ocupado. Intenta de nuevo en un segundo.");

  const url = new URL(NOMINATIM_URL);
  url.searchParams.set("q", parsed.data.query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "5");
  url.searchParams.set("countrycodes", "mx");
  url.searchParams.set("accept-language", "es");

  let response: Response;
  try {
    response = await (deps.fetcher ?? fetch)(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(6_000),
      cache: "no-store",
    });
  } catch {
    return fail(502, "upstream_unavailable", "El buscador de mapas no respondió. Intenta de nuevo o pega las coordenadas.");
  }
  if (!response.ok) {
    return fail(502, "upstream_unavailable", "El buscador de mapas no respondió. Intenta de nuevo o pega las coordenadas.");
  }
  const body = nominatimSchema.safeParse(await response.json().catch(() => null));
  if (!body.success) return fail(502, "bad_response", "Respuesta inesperada del buscador de mapas.");

  const hits: GeocodeHit[] = [];
  const seen = new Set<string>();
  for (const item of body.data) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    const hit = { label: item.display_name.slice(0, 200), lat: lat.toFixed(6), lng: lng.toFixed(6) };
    const dedupe = `${hit.lat},${hit.lng}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    hits.push(hit);
  }

  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: now(), hits });
  return { status: 200, body: { ok: true, code: hits.length ? "found" : "not_found", results: hits } };
}
