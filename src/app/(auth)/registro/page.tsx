import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui";

export const metadata: Metadata = { title: "Registro por invitación" };

/**
 * El alta de empresas es por invitación de NesAura Tech (decisión del dueño, 12-dic-2026).
 * El cierre real está en Supabase Auth ("Allow new users to sign up" desactivado); esta página
 * solo evita ofrecer un formulario que ya no funcionaría.
 */
export default function RegistroPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Registro por invitación</h1>
      <p className="text-ink-muted mt-1 mb-6 text-sm">
        El alta de empresas en el Checador Digital la hace NesAura Tech.
      </p>
      <Alert tone="info" title="¿Quieres usar el checador en tu empresa?">
        Solicita tu alta a NesAura Tech. Te enviaremos una invitación por correo para que crees tu
        contraseña y registres tu empresa.
      </Alert>
      <p className="text-ink-muted mt-6 text-center text-sm">
        ¿Ya tienes cuenta o una invitación?{" "}
        <Link href="/login" className="text-primary font-medium hover:underline">
          Inicia sesión
        </Link>
      </p>
    </>
  );
}
