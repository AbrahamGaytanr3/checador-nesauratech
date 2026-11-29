"use client";

import { useActionState } from "react";
import { FormStatus, initialFormState } from "@/components/auth/FormStatus";
import { Button, Card, CardDescription, CardTitle, Field, Input, Select } from "@/components/ui";
import { saveRulesAction } from "@/lib/team/actions";

export type Rules = {
  registrationMethod: string;
  qrTtlSeconds: string;
  gpsMaxAccuracyM: string;
  gpsToleranceM: string;
};

export function RulesForm({ rules }: { rules: Rules }) {
  const [state, formAction, pending] = useActionState(saveRulesAction, initialFormState);
  const v = state.values ?? rules;
  return (
    <form action={formAction}>
      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>Registro de asistencia</CardTitle>
          <CardDescription>
            Valores de toda la empresa. Cada sucursal puede usar su propio método (en Sucursales).
          </CardDescription>
        </div>
        <FormStatus state={state} />
        <Field
          label="Método de registro"
          hint="GPS: valida la ubicación del celular. QR: hay que escanear la pantalla de la sucursal. GPS + QR: exige ambas cosas en el mismo registro (lo más seguro)."
          error={state.errors?.registrationMethod}
        >
          {(p) => (
            <Select name="registrationMethod" defaultValue={v.registrationMethod} {...p}>
              <option value="gps">GPS</option>
              <option value="qr">QR</option>
              <option value="gps_qr">GPS + QR</option>
            </Select>
          )}
        </Field>
        <Field
          label="Vigencia del código QR (segundos)"
          hint="Cuánto dura cada código antes de vencer. Más corto = más difícil compartir una foto del código. 15 a 3600."
          error={state.errors?.qrTtlSeconds}
        >
          {(p) => <Input name="qrTtlSeconds" type="number" min={15} max={3600} step={1} required defaultValue={v.qrTtlSeconds} {...p} />}
        </Field>
        <Field
          label="Precisión máxima de GPS (metros)"
          hint="Si el celular reporta una precisión peor que este valor, se rechaza y se pide intentar en un lugar abierto. 5 a 1000."
          error={state.errors?.gpsMaxAccuracyM}
        >
          {(p) => <Input name="gpsMaxAccuracyM" type="number" min={5} max={1000} step={1} required defaultValue={v.gpsMaxAccuracyM} {...p} />}
        </Field>
        <Field
          label="Tolerancia de geocerca (metros)"
          hint="Margen que se suma al radio de cada sucursal para compensar el error normal del GPS. 0 a 500."
          error={state.errors?.gpsToleranceM}
        >
          {(p) => <Input name="gpsToleranceM" type="number" min={0} max={500} step={1} required defaultValue={v.gpsToleranceM} {...p} />}
        </Field>
        <div>
          <Button type="submit" loading={pending}>
            {pending ? "Guardando…" : "Guardar reglas"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
