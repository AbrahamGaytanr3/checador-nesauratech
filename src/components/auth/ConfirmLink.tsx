"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Alert, Button } from "@/components/ui";
import { parseConfirmParams, type ConfirmType } from "@/lib/auth/confirm";

const copy: Record<ConfirmType, { title: string; text: string; button: string }> = {
  recovery: {
    title: "Elige tu nueva contraseña",
    text: "Pulsa el botón para continuar y elegir una contraseña nueva.",
    button: "Continuar",
  },
  email: {
    title: "Confirma tu correo",
    text: "Pulsa el botón para confirmar tu correo y entrar.",
    button: "Confirmar correo",
  },
  signup: {
    title: "Confirma tu correo",
    text: "Pulsa el botón para confirmar tu correo y entrar.",
    button: "Confirmar correo",
  },
};

/** Muestra un botón que envía el token por POST; abrir el enlace por sí solo no lo gasta. */
export function ConfirmLink() {
  const sp = useSearchParams();
  const params = parseConfirmParams({
    token_hash: sp.get("token_hash"),
    type: sp.get("type"),
    next: sp.get("next"),
  });

  if (!params) {
    return (
      <Alert tone="warning" title="Enlace inválido">
        El enlace está incompleto o no es válido. Solicita uno nuevo desde{" "}
        <Link href="/recuperar" className="underline">
          ¿Olvidaste tu contraseña?
        </Link>{" "}
        o{" "}
        <Link href="/login" className="underline">
          inicia sesión
        </Link>
        .
      </Alert>
    );
  }

  const c = copy[params.type];
  return (
    <>
      <h1 className="text-2xl font-bold">{c.title}</h1>
      <p className="text-ink-muted mt-1 mb-6 text-sm">{c.text}</p>
      <form action="/auth/confirm" method="post" className="flex flex-col gap-4">
        <input type="hidden" name="token_hash" value={params.tokenHash} />
        <input type="hidden" name="type" value={params.type} />
        <input type="hidden" name="next" value={params.next} />
        <Button type="submit">{c.button}</Button>
      </form>
    </>
  );
}
