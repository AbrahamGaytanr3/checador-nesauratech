import { Clock, MapPin, QrCode, ShieldCheck } from "lucide-react";
import { InviteHashRedirect } from "@/components/auth/InviteHashRedirect";
import { Brand } from "@/components/layout/Brand";
import { ButtonLink, Card } from "@/components/ui";

const features = [
  {
    icon: MapPin,
    title: "GPS con geocercas",
    text: "Registra solo dentro del área autorizada de cada sucursal.",
  },
  {
    icon: QrCode,
    title: "QR dinámico",
    text: "Códigos que cambian cada minuto y no se pueden compartir.",
  },
  {
    icon: Clock,
    title: "Hora del servidor",
    text: "La hora oficial la marca el sistema, no el celular.",
  },
  {
    icon: ShieldCheck,
    title: "Datos aislados",
    text: "Cada empresa ve únicamente su información.",
  },
];

export default function Home() {
  return (
    <div className="from-primary-light to-canvas min-h-dvh bg-gradient-to-b">
      <InviteHashRedirect />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <Brand />
        <ButtonLink href="/login" variant="ghost" size="sm">
          Iniciar sesión
        </ButtonLink>
      </header>
      <main id="contenido" className="mx-auto max-w-5xl px-4 pt-10 pb-16">
        <h1 className="text-primary-dark text-4xl font-bold sm:text-5xl">Checador Digital</h1>
        <p className="text-ink-muted mt-2 text-lg">NesAura Tech</p>
        <p className="text-ink mt-4 max-w-xl">
          Control de asistencia para pequeñas y medianas empresas: entradas, salidas y descansos
          desde el celular, con validación por GPS, QR o ambos.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href="/registro" size="lg">
            Solicitar alta de mi empresa
          </ButtonLink>
          <ButtonLink href="/login" variant="outline" size="lg">
            Ya tengo cuenta
          </ButtonLink>
        </div>
        <ul className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {features.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Card className="flex gap-4">
                <span className="bg-primary-light text-primary grid size-11 shrink-0 place-items-center rounded-xl">
                  <Icon aria-hidden="true" className="size-6" />
                </span>
                <div>
                  <h2 className="font-semibold">{title}</h2>
                  <p className="text-ink-muted text-sm">{text}</p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
