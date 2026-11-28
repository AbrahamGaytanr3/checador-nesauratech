"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { signupAction } from "@/lib/auth/actions";
import { DEFAULT_TIMEZONE } from "@/lib/validation/auth";
import { FormStatus, initialFormState } from "./FormStatus";
import { TimezoneSelect } from "./TimezoneSelect";

export function SignupForm() {
  const [state, formAction, pending] = useActionState(signupAction, initialFormState);
  const v = state.values ?? {};

  if (state.status === "check-email") {
    return (
      <Alert tone="success" title="Revisa tu correo">
        Te enviamos un enlace para confirmar tu cuenta. Ábrelo desde este dispositivo para terminar
        de registrar tu empresa. Si no llega en unos minutos, revisa spam.
      </Alert>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormStatus state={state} />
      <fieldset className="flex flex-col gap-4">
        <legend className="text-ink-muted mb-2 text-sm font-semibold">Tus datos</legend>
        <Field label="Nombre completo" error={state.errors?.fullName}>
          {(p) => (
            <Input name="fullName" autoComplete="name" required defaultValue={v.fullName} {...p} />
          )}
        </Field>
        <Field label="Correo electrónico" error={state.errors?.email}>
          {(p) => (
            <Input
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              required
              defaultValue={v.email}
              {...p}
            />
          )}
        </Field>
        <Field label="Contraseña" hint="Mínimo 10 caracteres." error={state.errors?.password}>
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
      </fieldset>
      <fieldset className="flex flex-col gap-4">
        <legend className="text-ink-muted mb-2 text-sm font-semibold">Tu empresa</legend>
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
          {(p) => (
            <Input name="branchName" required defaultValue={v.branchName ?? "Matriz"} {...p} />
          )}
        </Field>
        <Field label="Zona horaria" error={state.errors?.timezone}>
          {(p) => (
            <TimezoneSelect name="timezone" defaultValue={v.timezone ?? DEFAULT_TIMEZONE} {...p} />
          )}
        </Field>
      </fieldset>
      <div>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="acceptTerms"
            required
            defaultChecked={v.acceptTerms === "on"}
            aria-invalid={state.errors?.acceptTerms ? true : undefined}
            aria-describedby={state.errors?.acceptTerms ? "terms-error" : undefined}
            className="accent-primary mt-1 size-4"
          />
          <span>
            Acepto el{" "}
            <Link href="/privacidad" target="_blank" className="text-primary underline">
              aviso de privacidad
            </Link>{" "}
            y los{" "}
            <Link href="/terminos" target="_blank" className="text-primary underline">
              términos del servicio
            </Link>
            .
          </span>
        </label>
        {state.errors?.acceptTerms && (
          <p id="terms-error" className="text-danger mt-1 text-xs font-medium">
            {state.errors.acceptTerms}
          </p>
        )}
      </div>
      <Button type="submit" size="lg" loading={pending}>
        {pending ? "Creando cuenta…" : "Crear cuenta"}
      </Button>
    </form>
  );
}
