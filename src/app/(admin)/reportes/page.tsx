import { Download, FileSpreadsheet } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { StageNotice } from "@/components/layout/StageNotice";
import { Button, Card, EmptyState, Field, Input, Select } from "@/components/ui";
import { demoBranches } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Reportes" };

export default function ReportesPage() {
  return (
    <>
      <PageHeader title="Reportes" description="Asistencia por periodo, sucursal y colaborador." />
      <StageNotice stage="etapa 6B (reportes y exportación)" what="generación y exportación" />
      <Card className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Reporte">
          {(p) => (
            <Select defaultValue="diario" {...p}>
              <option value="diario">Asistencia diaria</option>
              <option value="resumen">Resumen por periodo</option>
              <option value="incidencias">Incidencias</option>
            </Select>
          )}
        </Field>
        <Field label="Desde">{(p) => <Input type="date" {...p} />}</Field>
        <Field label="Hasta">{(p) => <Input type="date" {...p} />}</Field>
        <Field label="Sucursal">
          {(p) => (
            <Select defaultValue="todas" {...p}>
              <option value="todas">Todas</option>
              {demoBranches.map((b) => (
                <option key={b.id}>{b.name}</option>
              ))}
            </Select>
          )}
        </Field>
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
          <Button disabled>Generar</Button>
          <Button
            variant="outline"
            disabled
            icon={<FileSpreadsheet aria-hidden="true" className="size-5" />}
          >
            Exportar a Excel
          </Button>
          <Button
            variant="ghost"
            disabled
            icon={<Download aria-hidden="true" className="size-5" />}
          >
            CSV
          </Button>
        </div>
      </Card>
      <EmptyState title="Sin reporte generado" description="Elige los filtros y pulsa Generar." />
    </>
  );
}
