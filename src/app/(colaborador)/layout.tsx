import { Suspense, type ReactNode } from "react";
import { AuthLoading } from "@/components/auth/AuthLoading";
import { BottomNav } from "@/components/layout/BottomNav";
import { requireCollaboratorArea } from "@/lib/auth/guards";

async function CollaboratorGate({ children }: { children: ReactNode }) {
  await requireCollaboratorArea();
  return <>{children}</>;
}

async function CollaboratorNav() {
  const ctx = await requireCollaboratorArea();
  return <BottomNav canManage={ctx.canManage} />;
}

export default function CollaboratorLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-canvas mx-auto min-h-dvh max-w-md pb-24">
      <main id="contenido">
        <Suspense fallback={<AuthLoading />}>
          <CollaboratorGate>{children}</CollaboratorGate>
        </Suspense>
      </main>
      <Suspense fallback={null}>
        <CollaboratorNav />
      </Suspense>
    </div>
  );
}
