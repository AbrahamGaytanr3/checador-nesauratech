import type { ReactNode } from "react";

/** Encabezado azul de las pantallas del colaborador. */
export function CollaboratorHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="bg-primary rounded-b-3xl px-5 pt-6 pb-8 text-white">
      <h1 className="text-lg font-semibold">{title}</h1>
      {children}
    </header>
  );
}
