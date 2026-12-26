"use client";

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { Alert, Button } from "@/components/ui";

const errorSchema = z.object({ message: z.string(), details: z.array(z.string()).optional() });

/** Descarga para la autoridad: si el servidor la rechaza, muestra qué falta (un enlace directo solo mostraría «descarga fallida»). */
export function VerifiedDownload({ href }: { href: string }) {
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<z.infer<typeof errorSchema> | null>(null);

  async function download() {
    setPending(true);
    setProblem(null);
    try {
      const res = await fetch(href);
      if (!res.ok) {
        const body = errorSchema.safeParse(await res.json().catch(() => null));
        setProblem(body.success ? body.data : { message: "No se pudo generar el registro. Intenta de nuevo." });
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "registro-jornada.pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setProblem({ message: "Sin conexión. Revisa tu internet e intenta de nuevo." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-3 flex flex-col items-start gap-3">
      <Button type="button" onClick={download} loading={pending} icon={<ShieldCheck aria-hidden="true" className="size-5" />}>
        Descargar PDF verificado
      </Button>
      {problem && (
        <Alert tone="warning" title="No se descargó: faltan datos o hubo un problema">
          <p>{problem.message}</p>
          {problem.details && (
            <ul className="mt-2 list-disc pl-5">
              {problem.details.slice(0, 30).map((d) => (
                <li key={d}>{d}</li>
              ))}
              {problem.details.length > 30 && <li>Y {problem.details.length - 30} más.</li>}
            </ul>
          )}
        </Alert>
      )}
    </div>
  );
}
