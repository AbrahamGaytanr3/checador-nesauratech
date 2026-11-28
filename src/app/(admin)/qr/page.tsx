import { QrCode, RefreshCw } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { StageNotice } from "@/components/layout/StageNotice";
import { Button, Card, Field, Select } from "@/components/ui";
import { demoBranches } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Pantalla QR" };

export default function QrPage() {
  return (
    <>
      <PageHeader
        title="Pantalla QR"
        description="Muestra el código dinámico en una tableta o PC de la sucursal."
      />
      <StageNotice stage="etapa 5B (checador QR)" what="código QR dinámico" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="flex flex-col gap-4">
          <Field label="Sucursal">
            {(p) => (
              <Select {...p}>
                {demoBranches.map((b) => (
                  <option key={b.id}>{b.name}</option>
                ))}
              </Select>
            )}
          </Field>
          <Button disabled>Modo pantalla completa</Button>
          <Button
            variant="outline"
            disabled
            icon={<RefreshCw aria-hidden="true" className="size-5" />}
          >
            Revocar código actual
          </Button>
        </Card>
        <Card className="flex flex-col items-center justify-center gap-3 py-10 lg:col-span-2">
          <div className="border-line bg-canvas text-ink-muted grid size-64 place-items-center rounded-2xl border-2 border-dashed">
            <QrCode aria-hidden="true" className="size-24" />
          </div>
          <p className="text-ink-muted text-sm">
            El código se renovará automáticamente cada pocos segundos.
          </p>
        </Card>
      </div>
    </>
  );
}
