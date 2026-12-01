"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { Button } from "@/components/ui";

/** Vuelve a pedir los datos al servidor cada `seconds` y con el botón “Actualizar”. */
export function AutoRefresh({ seconds = 60, updatedAt }: { seconds?: number; updatedAt: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") startTransition(() => router.refresh());
    }, seconds * 1000);
    return () => window.clearInterval(id);
  }, [router, seconds]);

  return (
    <div className="flex items-center gap-3">
      <p className="text-ink-muted text-xs" aria-live="polite">
        Actualizado a las {updatedAt}
      </p>
      <Button
        variant="outline"
        size="sm"
        loading={pending}
        icon={<RefreshCw aria-hidden="true" className="size-4" />}
        onClick={() => startTransition(() => router.refresh())}
      >
        Actualizar
      </Button>
    </div>
  );
}
