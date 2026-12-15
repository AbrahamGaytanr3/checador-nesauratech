"use client";

import { useActionState } from "react";
import { Button, Card, CardDescription, CardTitle, Field, Input } from "@/components/ui";
import { updateProfileNameAction } from "@/lib/auth/actions";
import { FormStatus, initialFormState } from "./FormStatus";

export function ProfileNameForm({ fullName }: { fullName: string }) {
  const [state, formAction, pending] = useActionState(updateProfileNameAction, initialFormState);
  const v = state.values ?? { fullName };
  return (
    <form action={formAction}>
      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>Mi nombre</CardTitle>
          <CardDescription>Es el nombre que se muestra en tu cuenta y en los reportes.</CardDescription>
        </div>
        <FormStatus state={state} />
        <Field label="Nombre completo" error={state.errors?.fullName}>
          {(p) => <Input name="fullName" autoComplete="name" required defaultValue={v.fullName} {...p} />}
        </Field>
        <div>
          <Button type="submit" loading={pending}>
            {pending ? "Guardando…" : "Guardar nombre"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
