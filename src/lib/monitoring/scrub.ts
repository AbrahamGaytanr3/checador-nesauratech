/**
 * Filtro de datos personales para Sentry (solo captura de errores).
 *
 * Funciones puras, sin importar el SDK, para poder probarlas sin red.
 * Regla: a Sentry solo viaja el error técnico. Nunca correos, tokens, coordenadas,
 * cookies, encabezados, IP ni el fragmento `#...` de la URL (las invitaciones llevan
 * ahí la sesión: `#access_token=...`).
 */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// JWT (access/refresh token de Supabase): tres bloques base64url separados por puntos.
const JWT = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
// Pares de coordenadas decimales, p. ej. 21.1236, -101.6812
const COORDINATES = /-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}/g;
// Tokens sueltos en parámetros: access_token=..., refresh_token=..., token_hash=..., code=...
const TOKEN_PARAM = /\b(access_token|refresh_token|token_hash|token|code)=([^&\s"']+)/gi;

// CURP (18 caracteres) y RFC (12 o 13): identificadores oficiales de personas y empresas.
const CURP = /\b[A-Z]{4}\d{6}[A-Z]{6}[A-Z\d]\d\b/gi;
const RFC = /\b[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}\b/gi;

/** Quita correos, tokens, CURP, RFC y coordenadas de un texto libre (mensajes de error). */
export function redactText(text: string): string {
  return text
    .replace(JWT, "[token]")
    .replace(TOKEN_PARAM, "$1=[token]")
    .replace(EMAIL, "[correo]")
    .replace(CURP, "[curp]")
    .replace(RFC, "[rfc]")
    .replace(COORDINATES, "[coordenadas]");
}

/** Deja solo origen y ruta: sin consulta (`?...`) ni fragmento (`#...`). */
export function scrubUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    // URL relativa o inválida: se corta en el primer ? o #.
    return url.split("#")[0]!.split("?")[0]!;
  }
}

type Json = Record<string, unknown>;

function scrubBreadcrumbData(data: unknown): Json | undefined {
  if (!data || typeof data !== "object") return undefined;
  const out: Json = {};
  for (const [key, value] of Object.entries(data as Json)) {
    if (key === "url" || key === "from" || key === "to") {
      out[key] = typeof value === "string" ? scrubUrl(value) : value;
    } else if (key === "status_code" || key === "method" || key === "reason") {
      out[key] = value;
    }
    // Cualquier otro dato (cuerpo, parámetros, texto de elementos) se descarta.
  }
  return out;
}

/**
 * Filtro de migas de pan. Se descartan clics y consola (pueden contener nombres o datos
 * escritos por la persona) y se limpian las URL de las peticiones.
 */
export function scrubBreadcrumb<T extends { category?: string; message?: string; data?: unknown }>(
  breadcrumb: T,
): T | null {
  if (breadcrumb.category === "console" || breadcrumb.category?.startsWith("ui.")) return null;
  return {
    ...breadcrumb,
    message: breadcrumb.message ? redactText(breadcrumb.message) : breadcrumb.message,
    data: scrubBreadcrumbData(breadcrumb.data),
  };
}

type ScrubbableEvent = {
  message?: string;
  server_name?: string;
  user?: unknown;
  request?: {
    url?: string;
    headers?: unknown;
    cookies?: unknown;
    query_string?: unknown;
    data?: unknown;
    env?: unknown;
  };
  exception?: { values?: Array<{ value?: string }> };
  breadcrumbs?: Array<{ category?: string; message?: string; data?: unknown }>;
  extra?: unknown;
  contexts?: Json;
};

/**
 * Filtro final de cada evento antes de enviarlo.
 * Devuelve el mismo objeto modificado (Sentry espera el evento, no una copia).
 */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  delete event.user;
  delete event.server_name;
  delete event.extra;

  if (event.message) event.message = redactText(event.message);

  for (const value of event.exception?.values ?? []) {
    if (value.value) value.value = redactText(value.value);
  }

  if (event.request) {
    if (event.request.url) event.request.url = scrubUrl(event.request.url);
    delete event.request.headers;
    delete event.request.cookies;
    delete event.request.query_string;
    delete event.request.data;
    delete event.request.env;
  }

  if (event.contexts) {
    // Solo se conserva lo técnico: navegador, sistema, dispositivo y entorno de ejecución.
    const allowed = ["browser", "os", "device", "runtime", "app"];
    for (const key of Object.keys(event.contexts)) {
      if (!allowed.includes(key)) delete event.contexts[key];
    }
  }

  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs
      .map((b) => scrubBreadcrumb(b))
      .filter((b): b is NonNullable<typeof b> => b !== null);
  }

  return event;
}
