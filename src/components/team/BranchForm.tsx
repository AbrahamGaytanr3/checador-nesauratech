"use client";

import { useActionState } from "react";
import { FormStatus, initialFormState } from "@/components/auth/FormStatus";
import { Button, Card, CardDescription, CardTitle, Field, Input, Select } from "@/components/ui";
import { saveBranchAction } from "@/lib/team/actions";
import { MEXICO_TIMEZONES } from "@/lib/validation/auth";
import { METHOD_LABELS } from "@/lib/validation/team";

export type BranchFormValues = {
  id?: string;
  name: string;
  address: string;
  timezone: string;
  registrationMethod: string;
};

export function BranchForm({
  branch,
  companyMethodLabel,
}: {
  branch?: BranchFormValues;
  companyMethodLabel: string;
}) {
  const [state, formAction, pending] = useActionState(saveBranchAction, initialFormState);
  const v = state.values ?? branch ?? { name: "", address: "", timezone: "", registrationMethod: "" };
  const knownTz = !v.timezone || MEXICO_TIMEZONES.some((t) => t.value === v.timezone);
  return (
    <form action={formAction}>
      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>Datos de la sucursal</CardTitle>
          <CardDescription>Nombre, dirección, zona horaria y método de registro.</CardDescription>
        </div>
        {branch?.id && <input type="hidden" name="id" value={branch.id} />}
        <FormStatus state={state} />
        <Field label="Nombre" error={state.errors?.name}>
          {(p) => <Input name="name" required maxLength={120} defaultValue={v.name} {...p} />}
        </Field>
        <Field label="Dirección" hint="Opcional." error={state.errors?.address}>
          {(p) => <Input name="address" maxLength={200} defaultValue={v.address} {...p} />}
        </Field>
        <Field
          label="Zona horaria"
          hint="Si no eliges una, se usa la de la empresa."
          error={state.errors?.timezone}
        >
          {(p) => (
            <Select name="timezone" defaultValue={v.timezone} {...p}>
              <option value="">Usar la de la empresa</option>
              {!knownTz && <option value={v.timezone}>{v.timezone}</option>}
              {MEXICO_TIMEZONES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          label="Método de registro"
          hint={`El de la empresa es: ${companyMethodLabel}.`}
          error={state.errors?.registrationMethod}
        >
          {(p) => (
            <Select name="registrationMethod" defaultValue={v.registrationMethod} {...p}>
              <option value="">Usar el de la empresa</option>
              {Object.entries(METHOD_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div>
          <Button type="submit" loading={pending}>
            {pending ? "Guardando…" : branch?.id ? "Guardar sucursal" : "Crear sucursal"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
