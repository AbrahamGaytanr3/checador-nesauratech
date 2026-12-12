import type * as Sentry from "@sentry/nextjs";
import { scrubBreadcrumb, scrubEvent } from "./scrub";

type InitOptions = NonNullable<Parameters<typeof Sentry.init>[0]>;

/**
 * Opciones comunes de Sentry para navegador, servidor y edge.
 *
 * Solo captura de errores:
 * - sin rastreo de rendimiento (`tracesSampleRate: 0`) ni grabación de pantalla;
 * - `dataCollection` con todo apagado (en Sentry v11 lo no indicado se recolecta): sin IP ni usuario,
 *   sin cookies, sin encabezados, sin cuerpos de petición y sin parámetros de URL;
 * - todo evento y miga de pan pasan por el filtro de `scrub.ts`.
 *
 * Sin DSN el SDK queda apagado (`enabled: false`) y no envía nada.
 */
export function baseSentryOptions(dsn: string | undefined, release?: string): InitOptions {
  return {
    dsn,
    enabled: Boolean(dsn),
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    release,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      graphQL: { document: false, variables: false },
    },
    tracesSampleRate: 0,
    maxBreadcrumbs: 20,
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
    // Fallas de red esperadas: la app ya muestra «sin conexión» y no guarda nada en silencio.
    ignoreErrors: [
      "Failed to fetch",
      "Load failed",
      "NetworkError when attempting to fetch resource",
      "ResizeObserver loop completed with undelivered notifications",
    ],
  };
}
