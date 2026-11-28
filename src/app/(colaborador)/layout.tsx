import type { ReactNode } from "react";
import { BottomNav } from "@/components/layout/BottomNav";

export default function CollaboratorLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-canvas mx-auto min-h-dvh max-w-md pb-24">
      <main id="contenido">{children}</main>
      <BottomNav />
    </div>
  );
}
