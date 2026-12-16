import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions } from "@/lib/monitoring/options";

// Navegador: se lee la variable de forma literal para que Next la incruste en el bundle.
// Es el DSN público (no es secreto). Sin DSN, Sentry queda apagado.
Sentry.init({
  ...baseSentryOptions(
    process.env.NEXT_PUBLIC_SENTRY_DSN,
    process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
  ),
  // Sin clics (dom) ni consola: pueden contener nombres u otros datos escritos por la persona.
  integrations: (defaults) => [
    ...defaults.filter((integration) => integration.name !== "Console" && integration.name !== "Breadcrumbs"),
    Sentry.breadcrumbsIntegration({ dom: false }),
  ],
});
