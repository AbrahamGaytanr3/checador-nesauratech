"use client";

import { useActionState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { createCompanyAction } from "@/lib/auth/actions";
import { DEFAULT_TIMEZONE } from "@/lib/validation/auth";
import { FormStatus, initialFormState } from "./FormStatus";
import { TimezoneSelect } from "./TimezoneSelect";

export function OnboardingForm({
  prefill,
}: {
  prefill: { fullName?: string; companyName?: string; branchName?: string; timezone?: string };
}) {
  const [state, formAction, pending] = useActionState(createCompanyAction, initialFormState);
  const v = { ...prefill, ...state.values };
  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormStatus state={state} />
      <Field label="Tu nombre completo" hint="Así aparecerás como administrador." error={state.errors?.fullName}>
        {(p) => (
          <Input name="fullName" autoComplete="name" required defaultValue={v.fullName} {...p} />
        )}
      </Field>
      <Field label="Nombre de la empresa" error={state.errors?.companyName}>
        {(p) => (
          <Input
            name="companyName"
            autoComplete="organization"
            required
            defaultValue={v.companyName}
            {...p}
          />
        )}
      </Field>
      <Field
        label="Primera sucursal"
        hint="Puedes agregar más después."
        error={state.errors?.branchName}
      >
        {(p) => <Input name="branchName" required defaultValue={v.branchName ?? "Matriz"} {...p} />}
      </Field>
      <Field label="Zona horaria" error={state.errors?.timezone}>
        {(p) => (
          <TimezoneSelect name="timezone" defaultValue={v.timezone ?? DEFAULT_TIMEZONE} {...p} />
        )}
      </Field>
      <Button type="submit" size="lg" loading={pending}>
        {pending ? "Creando empresa…" : "Crear empresa"}
      </Button>
    </form>
  );
}
