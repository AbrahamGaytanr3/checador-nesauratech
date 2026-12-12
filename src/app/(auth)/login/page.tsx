import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Iniciar sesión</h1>
      <p className="text-ink-muted mt-1 mb-6 text-sm">Entra con tu cuenta personal.</p>
      <Suspense>
        <LoginForm />
      </Suspense>
      <div className="mt-6 flex flex-col gap-2 text-center text-sm">
        <Link href="/recuperar" className="text-primary font-medium hover:underline">
          ¿Olvidaste tu contraseña?
        </Link>
        <p className="text-ink-muted">
          ¿Tu empresa aún no usa el checador?{" "}
          <Link href="/registro" className="text-primary font-medium hover:underline">
            Solicita tu alta
          </Link>
        </p>
      </div>
    </>
  );
}
