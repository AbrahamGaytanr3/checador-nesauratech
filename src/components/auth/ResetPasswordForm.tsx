"use client";

import { useActionState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { resetPasswordAction } from "@/lib/auth/actions";
import { FormStatus, initialFormState } from "./FormStatus";

export function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(resetPasswordAction, initialFormState);
  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormStatus state={state} />
      <Field label="Nueva contraseña" hint="Mínimo 10 caracteres." error={state.errors?.password}>
        {(p) => (
          <Input
            type="password"
            name="password"
            autoComplete="new-password"
            minLength={10}
            required
            {...p}
          />
        )}
      </Field>
      <Field label="Confirma la contraseña" error={state.errors?.confirm}>
        {(p) => (
          <Input type="password" name="confirm" autoComplete="new-password" required {...p} />
        )}
      </Field>
      <Button type="submit" size="lg" loading={pending}>
        {pending ? "Guardando…" : "Guardar contraseña"}
      </Button>
    </form>
  );
}
