import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "@/components/layout/Brand";

// Textos legales: misma identidad que las pantallas de acceso, pero con ancho de lectura.
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="from-primary-light to-canvas flex min-h-dvh flex-col items-center bg-gradient-to-b px-4 py-10">
      <Link href="/" className="text-ink mb-6">
        <Brand />
      </Link>
      <main className="border-line bg-surface w-full max-w-3xl rounded-2xl border p-6 shadow-sm sm:p-10">
        {children}
      </main>
      <p className="text-ink-muted mt-6 text-center text-xs">
        © 2026 NesAura Tech ·{" "}
        <Link href="/privacidad" className="hover:underline">
          Aviso de privacidad
        </Link>{" "}
        ·{" "}
        <Link href="/terminos" className="hover:underline">
          Términos
        </Link>
      </p>
    </div>
  );
}
