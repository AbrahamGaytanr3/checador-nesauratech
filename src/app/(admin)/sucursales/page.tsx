import { MapPin, Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { statusTone } from "@/components/layout/statusTone";
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { demoBranches } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Sucursales" };

export default function SucursalesPage() {
  return (
    <>
      <PageHeader
        title="Sucursales"
        description="Ubicaciones, áreas autorizadas (geocercas) y método de registro."
        demo
        actions={
          <Button disabled title="Etapa 4B" icon={<Plus aria-hidden="true" className="size-5" />}>
            Nueva sucursal
          </Button>
        }
      />
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {demoBranches.map((b) => (
          <li key={b.id}>
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>{b.name}</CardTitle>
                  <CardDescription>{b.address}</CardDescription>
                </div>
                <Badge tone={statusTone(b.status)}>{b.status}</Badge>
              </CardHeader>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <dt className="text-ink-muted">Método</dt>
                <dd className="font-medium">{b.method}</dd>
                <dt className="text-ink-muted">Geocerca</dt>
                <dd className="flex items-center gap-1 font-medium">
                  <MapPin aria-hidden="true" className="text-primary size-4" />
                  {b.geofence}
                </dd>
              </dl>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
