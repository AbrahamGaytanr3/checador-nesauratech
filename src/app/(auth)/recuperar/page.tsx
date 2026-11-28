import type { Metadata } from "next";
import Link from "next/link";
import { StageNotice } from "@/components/layout/StageNotice";
import { Button, Field, Input } from "@/components/ui";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function RecuperarPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Recuperar contraseña</h1>
      <p className="text-ink-muted mt-1 mb-6 text-sm">
        Te enviaremos un enlace para crear una contraseña nueva.
      </p>
      <StageNotice stage="etapa 4 (autenticación)" what="recuperación de contraseña" />
      <form className="flex flex-col gap-4">
        <Field label="Correo electrónico">
          {(p) => <Input type="email" name="email" autoComplete="email" required {...p} />}
        </Field>
        <Button type="submit" size="lg" disabled>
          Enviar enlace
        </Button>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="text-primary font-medium hover:underline">
          Volver a iniciar sesión
        </Link>
      </p>
    </>
  );
}
