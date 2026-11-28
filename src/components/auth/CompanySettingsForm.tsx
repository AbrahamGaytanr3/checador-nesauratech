"use client";

import { useActionState } from "react";
import { Button, Card, CardDescription, CardTitle, Field, Input } from "@/components/ui";
import { updateCompanyAction } from "@/lib/auth/actions";
import { FormStatus, initialFormState } from "./FormStatus";
import { TimezoneSelect } from "./TimezoneSelect";

export function CompanySettingsForm({
  company,
}: {
  company: { name: string; legalName: string | null; timezone: string };
}) {
  const [state, formAction, pending] = useActionState(updateCompanyAction, initialFormState);
  const v = state.values ?? {
    name: company.name,
    legalName: company.legalName ?? "",
    timezone: company.timezone,
  };
  return (
    <form action={formAction}>
      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>Empresa</CardTitle>
          <CardDescription>Información general.</CardDescription>
        </div>
        <FormStatus state={state} />
        <Field label="Nombre comercial" error={state.errors?.name}>
          {(p) => <Input name="name" required defaultValue={v.name} {...p} />}
        </Field>
        <Field label="Razón social" hint="Opcional." error={state.errors?.legalName}>
          {(p) => <Input name="legalName" defaultValue={v.legalName} {...p} />}
        </Field>
        <Field
          label="Zona horaria predeterminada"
          hint="Se usa en sucursales que no tengan zona propia."
          error={state.errors?.timezone}
        >
          {(p) => <TimezoneSelect name="timezone" defaultValue={v.timezone} {...p} />}
        </Field>
        <div>
          <Button type="submit" loading={pending}>
            {pending ? "Guardando…" : "Guardar empresa"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
