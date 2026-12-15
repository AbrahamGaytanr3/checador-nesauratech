import { describe, expect, it, vi } from "vitest";
import { parseCoordinates, suggestDestinationName } from "@/lib/commissions/geo";
import { handleGeocode, type GeocodeDeps } from "@/lib/geocode/handler";
import { createRateLimiter } from "@/lib/security/rate-limit";

describe("parseCoordinates", () => {
  it("lee coordenadas simples con coma, espacio o punto y coma", () => {
    expect(parseCoordinates("19.4326, -99.1332")).toEqual({ kind: "point", point: { lat: "19.432600", lng: "-99.133200" } });
    expect(parseCoordinates("19.4326 -99.1332").kind).toBe("point");
    expect(parseCoordinates("19.4326;-99.1332").kind).toBe("point");
  });

  it("prefiere el pin exacto (!3d!4d) sobre el centro de la vista (@)", () => {
    const url = "https://www.google.com/maps/place/Obra/@21.1000,-101.6000,17z/data=!3m1!4b1!4m6!3m5!1sx!8m2!3d21.123456!4d-101.654321";
    expect(parseCoordinates(url)).toEqual({ kind: "point", point: { lat: "21.123456", lng: "-101.654321" } });
  });

  it("lee q=, query= y @ de enlaces de Google Maps y mlat/mlon de OpenStreetMap", () => {
    expect(parseCoordinates("https://www.google.com/maps?q=32.5149,-117.0382")).toEqual({
      kind: "point",
      point: { lat: "32.514900", lng: "-117.038200" },
    });
    expect(parseCoordinates("https://www.google.com/maps/search/?api=1&query=21.1,-101.6").kind).toBe("point");
    expect(parseCoordinates("https://www.google.com/maps/@20.5,-100.4,15z").kind).toBe("point");
    expect(parseCoordinates("https://www.openstreetmap.org/?mlat=20.5&mlon=-100.4#map=17/20.5/-100.4").kind).toBe("point");
  });

  it("rechaza valores fuera de rango y deja el texto para buscar como dirección", () => {
    expect(parseCoordinates("95.0, -99.1").kind).toBe("text");
    expect(parseCoordinates("19.4, -190.1").kind).toBe("text");
    expect(parseCoordinates("Av. Insurgentes Sur 1602").kind).toBe("text");
    expect(parseCoordinates("   ").kind).toBe("text");
  });

  it("avisa de los enlaces cortos de Google Maps", () => {
    expect(parseCoordinates("https://maps.app.goo.gl/AbCdEf123").kind).toBe("short_link");
  });
});

describe("suggestDestinationName", () => {
  it("toma la primera parte de la etiqueta y la recorta a 80", () => {
    expect(suggestDestinationName("Torre Latinoamericana, Centro, Cuauhtémoc, CDMX")).toBe("Torre Latinoamericana");
    expect(suggestDestinationName("x".repeat(200)).length).toBe(80);
  });
});

function session(opts: { sub?: string | null; roles?: { role: string }[]; rolesError?: boolean } = {}) {
  const sub = opts.sub === undefined ? "u1" : opts.sub;
  const chain = {
    select: () => chain,
    eq: () => chain,
    in: () => chain,
    limit: () =>
      Promise.resolve(opts.rolesError ? { data: null, error: { message: "boom" } } : { data: opts.roles ?? [{ role: "admin" }], error: null }),
  };
  return {
    auth: { getClaims: () => Promise.resolve(sub ? { data: { claims: { sub } }, error: null } : { data: null, error: { message: "x" } }) },
    from: () => chain,
  } as never;
}

function deps(over: Partial<GeocodeDeps> = {}): GeocodeDeps {
  return {
    userLimit: createRateLimiter({ limit: 20, windowMs: 60_000 }),
    globalLimit: createRateLimiter({ limit: 100, windowMs: 1_000 }),
    cache: new Map(),
    ...over,
  };
}

const nominatimOk = [
  { lat: "19.4326077", lon: "-99.133208", display_name: "Ciudad de México, México" },
  { lat: "19.4326077", lon: "-99.133208", display_name: "Duplicado, México" },
  { lat: "abc", lon: "1", display_name: "Roto" },
];

const jsonResponse = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });

describe("handleGeocode", () => {
  it("devuelve resultados limpios (sin duplicados ni coordenadas inválidas) y pide México", async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(nominatimOk));
    const r = await handleGeocode(session(), { query: "Zócalo CDMX" }, deps({ fetcher }));
    expect(r.status).toBe(200);
    expect(r.body.results).toEqual([{ label: "Ciudad de México, México", lat: "19.432608", lng: "-99.133208" }]);
    const url = fetcher.mock.calls[0]![0] as URL;
    expect(url.searchParams.get("countrycodes")).toBe("mx");
    expect(url.searchParams.get("q")).toBe("Zócalo CDMX");
    const init = fetcher.mock.calls[0]![1] as RequestInit;
    expect((init.headers as Record<string, string>)["User-Agent"]).toContain("NesAuraTech");
  });

  it("usa caché para la misma búsqueda (no vuelve a llamar al servicio)", async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(nominatimOk));
    const shared = deps({ fetcher });
    await handleGeocode(session(), { query: "Zócalo CDMX" }, shared);
    const again = await handleGeocode(session(), { query: "  zócalo   cdmx " }, shared);
    expect(again.status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("distingue «sin resultados» de un error", async () => {
    const r = await handleGeocode(session(), { query: "lugar inexistente" }, deps({ fetcher: vi.fn().mockResolvedValue(jsonResponse([])) }));
    expect(r.status).toBe(200);
    expect(r.body.code).toBe("not_found");
    expect(r.body.results).toEqual([]);
  });

  it("valida la consulta, la sesión y el rol antes de llamar al servicio", async () => {
    const fetcher = vi.fn();
    expect((await handleGeocode(session(), { query: "ab" }, deps({ fetcher }))).status).toBe(400);
    expect((await handleGeocode(session({ sub: null }), { query: "Zócalo" }, deps({ fetcher }))).status).toBe(401);
    expect((await handleGeocode(session({ roles: [] }), { query: "Zócalo" }, deps({ fetcher }))).status).toBe(403);
    expect((await handleGeocode(session({ rolesError: true }), { query: "Zócalo" }, deps({ fetcher }))).status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("respeta los límites por usuario y global", async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(nominatimOk));
    const userLimit = createRateLimiter({ limit: 1, windowMs: 60_000 });
    const d = deps({ fetcher, userLimit });
    expect((await handleGeocode(session(), { query: "uno dos" }, d)).status).toBe(200);
    expect((await handleGeocode(session(), { query: "tres cuatro" }, d)).status).toBe(429);

    const busy = deps({ fetcher: vi.fn(), globalLimit: () => ({ allowed: false, remaining: 0, retryAfterMs: 500 }) });
    const r = await handleGeocode(session(), { query: "cinco seis" }, busy);
    expect(r.status).toBe(429);
    expect(r.body.code).toBe("busy");
  });

  it("falla con mensaje claro si el servicio de mapas cae o responde basura", async () => {
    const down = await handleGeocode(session(), { query: "Zócalo" }, deps({ fetcher: vi.fn().mockRejectedValue(new Error("net")) }));
    expect(down.status).toBe(502);
    const http = await handleGeocode(session(), { query: "Zócalo2" }, deps({ fetcher: vi.fn().mockResolvedValue(jsonResponse({}, 500)) }));
    expect(http.status).toBe(502);
    const junk = await handleGeocode(session(), { query: "Zócalo3" }, deps({ fetcher: vi.fn().mockResolvedValue(jsonResponse({ a: 1 })) }));
    expect(junk.body.code).toBe("bad_response");
  });
});
