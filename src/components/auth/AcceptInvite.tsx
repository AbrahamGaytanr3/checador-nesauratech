"use client";

import { createBrowserClient } from "@supabase/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Spinner } from "@/components/ui";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Las invitaciones de Supabase (enviadas desde el servidor) regresan con la sesión en el
 * fragmento "#access_token=…". El fragmento nunca llega al servidor, así que se lee aquí,
 * se guarda la sesión en cookies y se manda a crear la contraseña.
 */
export function AcceptInvite() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    // Quita los tokens de la barra de direcciones y del historial.
    window.history.replaceState(null, "", window.location.pathname);

    const errorDescription = hash.get("error_description");
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    if (errorDescription || !accessToken || !refreshToken) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resultado de leer la URL una sola vez
      setError(
        errorDescription?.includes("expired")
          ? "La invitación expiró. Pide al administrador que te la reenvíe."
          : "El enlace de invitación no es válido o ya se usó. Pide al administrador que te la reenvíe.",
      );
      return;
    }

    const env = getPublicEnv();
    const supabase = createBrowserClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      { isSingleton: false, auth: { detectSessionInUrl: false } },
    );
    supabase.auth
      .setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error: sessionError }) => {
        if (sessionError) {
          setError("No pudimos validar tu invitación. Pide al administrador que te la reenvíe.");
          return;
        }
        router.replace("/restablecer?bienvenida=1");
      });
  }, [router]);

  if (error) {
    return (
      <Alert tone="warning" title="No se pudo aceptar la invitación">
        {error}{" "}
        <Link href="/login" className="underline">
          Ir a iniciar sesión
        </Link>
      </Alert>
    );
  }
  return (
    <p className="text-ink-muted flex items-center gap-2 text-sm">
      <Spinner label="Validando invitación" /> Validando tu invitación…
    </p>
  );
}
