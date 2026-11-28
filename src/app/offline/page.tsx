import { WifiOff } from "lucide-react";
import type { Metadata } from "next";
import { Brand } from "@/components/layout/Brand";

export const metadata: Metadata = { title: "Sin conexión" };

// Página estática (no usa datos) que el service worker guarda para mostrarla sin internet.
export default function OfflinePage() {
  return (
    <main
      id="contenido"
      className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center"
    >
      <Brand />
      <span className="bg-warning-light text-warning grid size-16 place-items-center rounded-full">
        <WifiOff aria-hidden="true" className="size-8" />
      </span>
      <h1 className="text-2xl font-bold">Sin conexión</h1>
      <p className="text-ink-muted max-w-sm">
        No se pudo confirmar el registro. Intenta nuevamente cuando tengas conexión.
      </p>
      <p className="text-ink-muted max-w-sm text-sm">
        Ningún movimiento se guarda mientras no haya internet: el registro solo es válido cuando el
        servidor lo confirma.
      </p>
      <a
        href="/inicio"
        className="bg-primary mt-2 inline-flex min-h-11 items-center rounded-xl px-5 font-semibold text-white"
      >
        Reintentar
      </a>
    </main>
  );
}
