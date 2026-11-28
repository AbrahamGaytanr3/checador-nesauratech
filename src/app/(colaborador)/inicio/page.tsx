import { Clock, Coffee, Fingerprint, MapPin, QrCode } from "lucide-react";
import type { Metadata } from "next";
import { LiveClock } from "@/components/checador/LiveClock";
import { CollaboratorHeader } from "@/components/layout/CollaboratorHeader";
import { Badge, Button, Card } from "@/components/ui";
import { DEMO_NOTICE, demoCollaborator } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Inicio" };

export default function InicioPage() {
  return (
    <>
      <CollaboratorHeader title="Checador Digital">
        <p className="mt-1 flex items-center gap-1 text-sm text-blue-100">
          <MapPin aria-hidden="true" className="size-4" />
          {demoCollaborator.branch}
        </p>
        <div className="mt-6">
          <LiveClock />
        </div>
      </CollaboratorHeader>

      <div className="-mt-6 flex flex-col gap-4 px-4">
        <Card className="flex flex-col items-center gap-4 text-center">
          <Badge tone="neutral" icon={<Clock aria-hidden="true" className="size-3.5" />}>
            Estado: Sin entrada registrada
          </Badge>

          <button
            type="button"
            disabled
            aria-describedby="registro-pendiente"
            className="border-primary-light bg-primary grid size-48 place-items-center rounded-full border-8 text-white shadow-lg disabled:opacity-70"
          >
            <span className="flex flex-col items-center gap-2">
              <Fingerprint aria-hidden="true" className="size-14" />
              <span className="px-6 text-base leading-tight font-semibold">Registrar entrada</span>
            </span>
          </button>
          <p id="registro-pendiente" className="text-warning text-sm font-medium">
            Disponible en la etapa del checador GPS (prompt 06).
          </p>

          <Button
            variant="outline"
            disabled
            icon={<Coffee aria-hidden="true" className="size-5" />}
          >
            Iniciar descanso
          </Button>
        </Card>

        <Card>
          <dl className="grid grid-cols-1 gap-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-muted">Método habilitado</dt>
              <dd className="flex items-center gap-1 font-medium">
                <MapPin aria-hidden="true" className="text-primary size-4" />
                <QrCode aria-hidden="true" className="text-primary size-4" />
                {demoCollaborator.method}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-muted">Último movimiento</dt>
              <dd className="font-medium">Sin registros hoy</dd>
            </div>
          </dl>
          <p className="text-ink-muted mt-3 text-xs">{DEMO_NOTICE}</p>
        </Card>
      </div>
    </>
  );
}
