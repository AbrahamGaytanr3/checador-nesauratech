"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/**
 * Último recurso: se muestra solo si falla el diseño raíz de la app.
 * Reporta el error a Sentry (si está configurado) y ofrece reintentar.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="es-MX">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "2rem", textAlign: "center" }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700 }}>Algo salió mal</h1>
        <p style={{ marginTop: "0.75rem" }}>
          Ocurrió un error inesperado. Intenta de nuevo; si continúa, avisa a tu administrador.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          style={{
            marginTop: "1.5rem",
            padding: "0.75rem 1.5rem",
            borderRadius: "0.5rem",
            border: "none",
            background: "#1565C0",
            color: "#fff",
            fontSize: "1rem",
          }}
        >
          Reintentar
        </button>
      </body>
    </html>
  );
}
