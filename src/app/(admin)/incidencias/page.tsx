import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { statusTone } from "@/components/layout/statusTone";
import { Badge, Button, Table, Td, Th } from "@/components/ui";
import { demoIncidents } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Incidencias" };

export default function IncidenciasPage() {
  return (
    <>
      <PageHeader
        title="Incidencias"
        description="Retardos, registros incompletos y correcciones."
        demo
      />
      <Table caption="Incidencias">
        <thead>
          <tr>
            <Th>Fecha</Th>
            <Th>Colaborador</Th>
            <Th>Tipo</Th>
            <Th>Detalle</Th>
            <Th>Estado</Th>
            <Th>Acción</Th>
          </tr>
        </thead>
        <tbody>
          {demoIncidents.map((i) => (
            <tr key={i.date + i.name}>
              <Td>{i.date}</Td>
              <Td className="font-medium">{i.name}</Td>
              <Td>{i.type}</Td>
              <Td className="text-ink-muted">{i.detail}</Td>
              <Td>
                <Badge tone={statusTone(i.status)}>{i.status}</Badge>
              </Td>
              <Td>
                <Button variant="ghost" size="sm" disabled title="Etapa 6A">
                  Resolver
                </Button>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
