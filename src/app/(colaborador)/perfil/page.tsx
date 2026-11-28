import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import { CollaboratorHeader } from "@/components/layout/CollaboratorHeader";
import { Button, Card } from "@/components/ui";
import { DEMO_NOTICE, demoCollaborator } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Mi perfil" };

const rows: Array<[string, string]> = [
  ["Nombre", demoCollaborator.name],
  ["Número de empleado", demoCollaborator.code],
  ["Correo", demoCollaborator.email],
  ["Sucursal", demoCollaborator.branch],
  ["Horario", demoCollaborator.schedule],
];

export default function PerfilPage() {
  return (
    <>
      <CollaboratorHeader title="Mi perfil" />
      <div className="-mt-4 flex flex-col gap-4 px-4">
        <Card>
          <dl className="flex flex-col gap-3 text-sm">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt className="text-ink-muted">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Button variant="outline" disabled icon={<LogOut aria-hidden="true" className="size-5" />}>
          Cerrar sesión (etapa 4)
        </Button>
        <p className="text-ink-muted px-1 text-xs">{DEMO_NOTICE}</p>
      </div>
    </>
  );
}
