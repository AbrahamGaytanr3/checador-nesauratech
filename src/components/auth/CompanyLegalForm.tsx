"use client";

import { useActionState } from "react";
import { Button, Card, CardDescription, CardTitle, Field, Input } from "@/components/ui";
import { updateCompanyLegalAction } from "@/lib/auth/actions";
import { FormStatus, initialFormState } from "./FormStatus";

export function CompanyLegalForm({
  company,
}: {
  company: { taxId: string; employerRegistration: string };
}) {
  const [state, formAction, pending] = useActionState(updateCompanyLegalAction, initialFormState);
  const v = state.values ?? company;
  return (
    <form action={formAction}>
      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>Datos legales</CardTitle>
          <CardDescription>
            Junto con la razón social (arriba), aparecen en el registro de jornada que entregas a la autoridad laboral. Si faltan, la descarga verificada te avisará.
          </CardDescription>
        </div>
        <FormStatus state={state} />
        <Field label="RFC" hint="12 caracteres (persona moral) o 13 (persona física)." error={state.errors?.taxId}>
          {(p) => <Input name="taxId" maxLength={13} autoComplete="off" className="uppercase" defaultValue={v.taxId} {...p} />}
        </Field>
        <Field label="Registro patronal (IMSS)" error={state.errors?.employerRegistration}>
          {(p) => <Input name="employerRegistration" maxLength={40} autoComplete="off" defaultValue={v.employerRegistration} {...p} />}
        </Field>
        <div>
          <Button type="submit" loading={pending}>
            {pending ? "Guardando…" : "Guardar datos legales"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
