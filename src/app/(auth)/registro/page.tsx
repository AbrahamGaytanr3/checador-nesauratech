import type { Metadata } from "next";
import Link from "next/link";
import { SignupForm } from "@/components/auth/SignupForm";

export const metadata: Metadata = { title: "Registrar empresa" };

export default function RegistroPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Registrar mi empresa</h1>
      <p className="text-ink-muted mt-1 mb-6 text-sm">
        Crea tu cuenta de administrador y la primera sucursal.
      </p>
      <SignupForm />
      <p className="text-ink-muted mt-6 text-center text-sm">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="text-primary font-medium hover:underline">
          Inicia sesión
        </Link>
      </p>
    </>
  );
}
