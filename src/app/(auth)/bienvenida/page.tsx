import type { Metadata } from "next";
import { AcceptInvite } from "@/components/auth/AcceptInvite";

export const metadata: Metadata = { title: "Aceptar invitación" };

export default function BienvenidaPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Bienvenido al checador</h1>
      <p className="text-ink-muted mt-1 mb-6 text-sm">
        Estamos activando tu cuenta; enseguida crearás tu contraseña.
      </p>
      <AcceptInvite />
    </>
  );
}
