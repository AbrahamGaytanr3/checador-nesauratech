import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { StageNotice } from "@/components/layout/StageNotice";
import { Button, Card, CardDescription, CardTitle, Field, Input, Select } from "@/components/ui";
import { demoCompany } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Configuración" };

export default function ConfiguracionPage() {
  return (
    <>
      <PageHeader title="Configuración" description="Datos de la empresa y reglas de registro." />
      <StageNotice stage="etapa 4A y 5B" what="guardar configuración" />
      <form className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <div>
            <CardTitle>Empresa</CardTitle>
            <CardDescription>Información general.</CardDescription>
          </div>
          <Field label="Nombre comercial">
            {(p) => <Input defaultValue={demoCompany.name} {...p} />}
          </Field>
          <Field label="Razón social">{(p) => <Input {...p} />}</Field>
          <Field label="Zona horaria predeterminada">
            {(p) => (
              <Select defaultValue="America/Mexico_City" {...p}>
                <option value="America/Mexico_City">Centro (Ciudad de México)</option>
                <option value="America/Cancun">Sureste (Cancún)</option>
                <option value="America/Mazatlan">Pacífico (Mazatlán)</option>
                <option value="America/Tijuana">Noroeste (Tijuana)</option>
              </Select>
            )}
          </Field>
        </Card>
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
        </Card>
        <div className="lg:col-span-2">
          <Button type="submit" disabled>
            Guardar cambios
          </Button>
        </div>
      </form>
    </>
  );
}
