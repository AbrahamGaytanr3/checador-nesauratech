import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { StageNotice } from "@/components/layout/StageNotice";
import { Button, Card, CardDescription, CardTitle, Field, Input, Select } from "@/components/ui";
import { Suspense } from "react";
import { CompanySettingsForm } from "@/components/auth/CompanySettingsForm";
import { requireAdmin } from "@/lib/auth/guards";

async function CompanyCard() {
  const ctx = await requireAdmin();
  return (
    <CompanySettingsForm
      company={{
        name: ctx.company.name,
        legalName: ctx.company.legalName,
        timezone: ctx.company.timezone,
      }}
    />
  );
}

export const metadata: Metadata = { title: "Configuración" };

export default function ConfiguracionPage() {
  return (
    <>
      <PageHeader title="Configuración" description="Datos de la empresa y reglas de registro." />
      <StageNotice stage="etapa 5" what="guardar las reglas de registro" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Suspense fallback={<Card>Cargando…</Card>}>
          <CompanyCard />
        </Suspense>
        <Card className="flex flex-col gap-4">
          <div>
            <CardTitle>Registro de asistencia</CardTitle>
            <CardDescription>Cada sucursal puede usar un método distinto.</CardDescription>
          </div>
          <Field label="Método de registro" hint="GPS + QR exige ambas validaciones.">
            {(p) => (
              <Select defaultValue="gps_qr" {...p}>
                <option value="gps">GPS</option>
                <option value="qr">QR</option>
                <option value="gps_qr">GPS + QR</option>
              </Select>
            )}
          </Field>
          <Field
            label="Precisión máxima de GPS (metros)"
            hint="Se rechazan ubicaciones menos precisas. 5 a 1000."
          >
            {(p) => <Input type="number" min={5} max={1000} defaultValue={100} {...p} />}
          </Field>
          <Field
            label="Tolerancia de geocerca (metros)"
            hint="Margen adicional al radio de la sucursal. 0 a 500."
          >
            {(p) => <Input type="number" min={0} max={500} defaultValue={20} {...p} />}
          </Field>
          <Field label="Vigencia del código QR (segundos)" hint="15 a 3600.">
            {(p) => <Input type="number" min={15} max={3600} defaultValue={60} {...p} />}
          </Field>
          <div>
            <Button type="button" disabled title="Etapa 5">
              Guardar reglas (etapa 5)
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
