import type { Metadata } from "next";
import Link from "next/link";
import { RecoverForm } from "@/components/auth/RecoverForm";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function RecuperarPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Recuperar contraseña</h1>
      <p className="text-ink-muted mt-1 mb-6 text-sm">
        Te enviaremos un enlace para crear una contraseña nueva.
      </p>
      <RecoverForm />
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="text-primary font-medium hover:underline">
          Volver a iniciar sesión
        </Link>
      </p>
    </>
  );
}
