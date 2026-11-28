import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthLoading } from "@/components/auth/AuthLoading";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { Alert } from "@/components/ui";
import { getSessionContext } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Nueva contraseña" };

async function ResetGate() {
  const ctx = await getSessionContext();
  if (!ctx) {
    return (
      <Alert tone="warning" title="Enlace inválido o vencido">
        Solicita un enlace nuevo en{" "}
        <Link href="/recuperar" className="underline">
          ¿Olvidaste tu contraseña?
        </Link>
        .
      </Alert>
    );
  }
  return <ResetPasswordForm />;
}

export default function RestablecerPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Crea tu contraseña</h1>
      <p className="text-ink-muted mt-1 mb-6 text-sm">
        Usa al menos 10 caracteres. La usarás para entrar al checador.
      </p>
      <Suspense fallback={<AuthLoading label="Verificando enlace…" />}>
        <ResetGate />
      </Suspense>
    </>
  );
}
