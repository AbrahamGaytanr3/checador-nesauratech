"use client";

import { useActionState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { recoverAction } from "@/lib/auth/actions";
import { FormStatus, initialFormState } from "./FormStatus";

export function RecoverForm() {
  const [state, formAction, pending] = useActionState(recoverAction, initialFormState);
  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormStatus state={state} />
      {state.status !== "success" && (
        <>
          <Field label="Correo electrónico" error={state.errors?.email}>
            {(p) => (
              <Input
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                required
                defaultValue={state.values?.email}
                {...p}
              />
            )}
          </Field>
          <Button type="submit" size="lg" loading={pending}>
            {pending ? "Enviando…" : "Enviar enlace"}
          </Button>
        </>
      )}
    </form>
  );
}
