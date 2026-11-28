/*
 * Service worker del Checador Digital (NesAura Tech).
 *
 * Reglas (CLAUDE.md §5 y Doc 03 §7):
 *  - Solo se guarda en caché el "app shell" estático: /_next/static, íconos y la página /offline.
 *  - NUNCA se guardan páginas con datos, /api/* ni peticiones a otros dominios (Supabase).
 *  - Las navegaciones siempre van a la red; si no hay conexión se muestra /offline.
 *  - No hay cola de registros sin conexión: un registro solo vale si el servidor lo confirma.
 */
const VERSION = "v1";
const STATIC_CACHE = `checador-static-${VERSION}`;
const PRECACHE = ["/offline", "/icons/icon-192.png", "/icons/icon-512.png", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith("checador-") && k !== STATIC_CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isCacheableStatic(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase y terceros: sin intervención
  if (url.pathname.startsWith("/api/")) return; // datos: siempre red, nunca caché

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        return (await cache.match("/offline")) ?? Response.error();
      }),
    );
    return;
  }

  if (isCacheableStatic(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
  }
});
