import type { Metadata } from "next";
import { Alert } from "@/components/ui";
import { logoutAction } from "@/lib/auth/actions";

export const metadata: Metadata = { title: "Sin acceso" };

export default function SinAccesoPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Tu cuenta aún no tiene acceso</h1>
      <Alert tone="warning" className="mt-4">
        Tu usuario pertenece a una empresa, pero no está vinculado a un colaborador activo ni tiene
        un rol de supervisión. Pide al administrador que te dé de alta.
      </Alert>
      <form action={logoutAction} className="mt-6">
        <button type="submit" className="text-primary text-sm font-medium hover:underline">
          Cerrar sesión
        </button>
      </form>
    </>
  );
}
