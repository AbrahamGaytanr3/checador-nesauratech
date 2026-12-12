import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions } from "@/lib/monitoring/options";

// Edge (el proxy de sesión corre aquí). Sin DSN queda apagado.
Sentry.init({
  ...baseSentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN, process.env.VERCEL_GIT_COMMIT_SHA),
  // Sin migas de consola: los registros del servidor pueden mencionar datos de personas.
  integrations: (defaults) => defaults.filter((integration) => integration.name !== "Console"),
});
