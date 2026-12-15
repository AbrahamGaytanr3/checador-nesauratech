import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";
import { parseCoordinates } from "@/lib/commissions/geo";
import type { RateLimitResult } from "@/lib/security/rate-limit";
import { buildQueryVariants, hasHouseNumber, type QueryLevel } from "./variants";

type Session = Pick<SupabaseClient<Database>, "auth" | "from">;
type Body = { ok: boolean; code: string; message?: string; [k: string]: unknown };
export type GeocodeResult = { status: number; body: Body };
export type GeocodeHit = { label: string; lat: string; lng: string };
export type CacheEntry = { at: number; hits: GeocodeHit[]; level: QueryLevel; approximate: boolean };

/** Espacia las llamadas a Nominatim (máx. 1 por segundo por instancia): las encola, no las rechaza. */
export function createThrottle(
  gapMs = 1_100,
  now: () => number = Date.now,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
) {
  let next = 0;
  return async () => {
    const t = now();
    const wait = Math.max(0, next - t);
    next = Math.max(t, next) + gapMs;
    if (wait > 0) await sleep(wait);
  };
}

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
/** La política de uso de Nominatim exige identificar la aplicación y un contacto. */
const USER_AGENT = "ChecadorDigital-NesAuraTech/1.0 (soporte_nesauratech@gmail.com)";
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 200;

const querySchema = z.object({ query: z.string().trim().min(3).max(400) });

const nominatimSchema = z.array(
  z.object({ lat: z.string(), lon: z.string(), display_name: z.string(), addresstype: z.string().optional() }),
);

const PRECISE_TYPES = new Set(["house", "building", "amenity", "shop", "office", "tourism", "leisure", "craft", "man_made"]);
const SHORT_LINK_HOSTS = new Set(["maps.app.goo.gl", "goo.gl"]);
const GOOGLE_HOSTS = new Set([...SHORT_LINK_HOSTS, "google.com", "www.google.com", "maps.google.com", "google.com.mx", "www.google.com.mx"]);

export type GeocodeDeps = {
  fetcher?: typeof fetch;
  /** Por usuario (evita abuso desde una cuenta). */
  userLimit: (key: string) => RateLimitResult;
  /** Espaciado global de la instancia: Nominatim permite como máximo 1 solicitud por segundo. */
  throttle: () => Promise<void>;
  cache?: Map<string, CacheEntry>;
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

/** Sigue (hasta 4 saltos) un enlace corto de Google Maps y lee las coordenadas del destino. Solo hosts de Google. */
async function resolveGoogleLink(link: string, fetcher: typeof fetch): Promise<GeocodeHit | null> {
  let current = link;
  for (let hop = 0; hop < 4; hop++) {
    let url: URL;
    try {
      url = new URL(current);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" || !GOOGLE_HOSTS.has(url.hostname)) return null;
    let response: Response;
    try {
      response = await fetcher(url, { redirect: "manual", signal: AbortSignal.timeout(6_000), cache: "no-store" });
    } catch {
      return null;
    }
    const location = response.headers.get("location");
    if (!location) return null;
    const next = new URL(location, url).toString();
    const found = parseCoordinates(next);
    if (found.kind === "point") {
      return { label: "Ubicación del enlace de Google Maps", lat: found.point.lat, lng: found.point.lng };
    }
    current = next;
  }
  return null;
}

/**
 * Busca una dirección o lugar en OpenStreetMap (Nominatim, solo México). Prueba de lo más exacto a lo
 * más general y avisa si el resultado es aproximado. También resuelve enlaces cortos de Google Maps.
 */
export async function handleGeocode(session: Session, raw: unknown, deps: GeocodeDeps): Promise<GeocodeResult> {
  const parsed = querySchema.safeParse(raw);
  if (!parsed.success) return fail(400, "invalid_request", "Escribe al menos 3 letras de la dirección o lugar.");
  const denied = await requireManager(session);
  if (denied) return denied;

  const now = deps.now ?? Date.now;
  const fetcher = deps.fetcher ?? fetch;
  const cache = deps.cache ?? new Map<string, CacheEntry>();
  const query = parsed.data.query;

  const { data: claims } = await session.auth.getClaims();
  const mine = deps.userLimit(String(claims?.claims?.sub ?? ""));
  if (!mine.allowed) return fail(429, "rate_limited", "Demasiadas búsquedas. Espera un momento e intenta de nuevo.");

  // Enlace corto de Google Maps: se sigue su redirección para leer el punto exacto.
  const asLink = parseCoordinates(query);
  if (asLink.kind === "short_link") {
    const hit = await resolveGoogleLink(query, fetcher);
    if (!hit) {
      return fail(422, "unreadable_link", "No pudimos leer ese enlace. Ábrelo en Google Maps, copia las coordenadas o escribe la dirección.");
    }
    return { status: 200, body: { ok: true, code: "found", approximate: false, level: "exact", results: [hit] } };
  }

  const key = query.toLowerCase().replace(/\s+/g, " ");
  const cached = cache.get(key);
  if (cached && now() - cached.at < CACHE_TTL_MS) {
    return {
      status: 200,
      body: { ok: true, code: cached.hits.length ? "found" : "not_found", approximate: cached.approximate, level: cached.level, results: cached.hits },
    };
  }

  let level: QueryLevel = "exact";
  let hits: GeocodeHit[] = [];
  let preciseHit = false;
  let failedCalls = 0;
  const variants = buildQueryVariants(query);
  for (const variant of variants) {
    await deps.throttle();
    const url = new URL(NOMINATIM_URL);
    url.searchParams.set("q", variant.q);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "5");
    url.searchParams.set("countrycodes", "mx");
    url.searchParams.set("accept-language", "es");
    url.searchParams.set("dedupe", "1");

    let response: Response;
    try {
      response = await fetcher(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(6_000),
        cache: "no-store",
      });
    } catch {
      failedCalls++;
      continue;
    }
    if (!response.ok) {
      failedCalls++;
      continue;
    }
    const body = nominatimSchema.safeParse(await response.json().catch(() => null));
    if (!body.success) {
      failedCalls++;
      continue;
    }

    const found: GeocodeHit[] = [];
    const seen = new Set<string>();
    let precise = false;
    for (const item of body.data) {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
      const hit = { label: item.display_name.slice(0, 200), lat: lat.toFixed(6), lng: lng.toFixed(6) };
      const dedupe = `${hit.lat},${hit.lng}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      found.push(hit);
      if (item.addresstype && PRECISE_TYPES.has(item.addresstype)) precise = true;
    }
    if (found.length > 0) {
      hits = found;
      level = variant.level;
      preciseHit = precise;
      break;
    }
  }

  // Si todas las llamadas fallaron es un problema del servicio, no «sin resultados».
  if (hits.length === 0 && failedCalls === variants.length) {
    return fail(502, "upstream_unavailable", "El buscador de mapas no respondió. Intenta de nuevo o pega las coordenadas.");
  }

  // Aproximado = se tuvo que simplificar la dirección, o se pidió un número y el mapa solo tiene la calle.
  const approximate = hits.length > 0 && (level !== "exact" || (hasHouseNumber(query) && !preciseHit));

  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  if (failedCalls === 0) cache.set(key, { at: now(), hits, level, approximate });
  return {
    status: 200,
    body: { ok: true, code: hits.length ? "found" : "not_found", approximate, level, results: hits },
  };
}
