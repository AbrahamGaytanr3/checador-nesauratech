import * as Sentry from "@sentry/nextjs";

// Next.js llama a `register` una vez al arrancar cada instancia del servidor.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

// Reporta a Sentry los errores no controlados de Server Components, acciones y route handlers.
export const onRequestError = Sentry.captureRequestError;
