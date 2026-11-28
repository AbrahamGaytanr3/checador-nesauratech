"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Alert, Button, Field, Input } from "@/components/ui";
import { loginAction } from "@/lib/auth/actions";
import { FormStatus, initialFormState } from "./FormStatus";

const reasons: Record<string, { tone: "warning" | "info"; text: string }> = {
  desactivada: {
    tone: "warning",
    text: "Tu cuenta está desactivada. Si crees que es un error, habla con el administrador de tu empresa.",
  },
  enlace: {
    tone: "warning",
    text: "El enlace expiró o ya se usó. Inicia sesión o solicita uno nuevo.",
  },
};

export function LoginForm() {
  const params = useSearchParams();
  const reason = reasons[params.get("motivo") ?? ""];
  const next = params.get("next") ?? "";
  const [state, formAction, pending] = useActionState(loginAction, initialFormState);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {reason && state.status === "idle" && <Alert tone={reason.tone}>{reason.text}</Alert>}
      <FormStatus state={state} />
      <input type="hidden" name="next" value={next} />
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
      <Field label="Contraseña" error={state.errors?.password}>
        {(p) => (
          <Input type="password" name="password" autoComplete="current-password" required {...p} />
        )}
      </Field>
      <Button type="submit" size="lg" loading={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
