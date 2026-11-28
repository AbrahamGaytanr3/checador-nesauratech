import type { Metadata } from "next";
import Link from "next/link";
import { StageNotice } from "@/components/layout/StageNotice";
import { Button, Field, Input } from "@/components/ui";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Iniciar sesión</h1>
      <p className="text-ink-muted mt-1 mb-6 text-sm">Entra con tu cuenta personal.</p>
      <StageNotice stage="etapa 4 (autenticación)" what="inicio de sesión" />
      <form className="flex flex-col gap-4" aria-describedby="login-nota">
        <Field label="Correo electrónico">
          {(p) => (
            <Input
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              required
              {...p}
            />
          )}
        </Field>
        <Field label="Contraseña">
          {(p) => (
            <Input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              {...p}
            />
          )}
        </Field>
        <Button type="submit" size="lg" disabled>
          Entrar
        </Button>
        <p id="login-nota" className="sr-only">
          El formulario se habilita en la etapa 4.
        </p>
      </form>
      <div className="mt-6 flex flex-col gap-2 text-center text-sm">
        <Link href="/recuperar" className="text-primary font-medium hover:underline">
          ¿Olvidaste tu contraseña?
        </Link>
        <p className="text-ink-muted">
          ¿Tu empresa aún no usa el checador?{" "}
          <Link href="/registro" className="text-primary font-medium hover:underline">
            Regístrala
          </Link>
        </p>
      </div>
    </>
  );
}
