import type { Metadata } from "next";
import type { ReactNode } from "react";

// Pantalla fija de recepción: sin menú ni enlaces. No se indexa.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function KioskLayout({ children }: { children: ReactNode }) {
  return <main id="contenido" className="bg-white text-slate-900 min-h-dvh">{children}</main>;
}
