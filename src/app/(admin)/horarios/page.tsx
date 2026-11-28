import { Moon, Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, Button, Table, Td, Th } from "@/components/ui";
import { demoSchedules } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Horarios" };

export default function HorariosPage() {
  return (
    <>
      <PageHeader
        title="Horarios"
        description="Turnos, días laborales y tolerancias de entrada."
        demo
        actions={
          <Button disabled title="Etapa 6A" icon={<Plus aria-hidden="true" className="size-5" />}>
            Nuevo horario
          </Button>
        }
      />
      <Table caption="Horarios configurados">
        <thead>
          <tr>
            <Th>Nombre</Th>
            <Th>Horario</Th>
            <Th>Días</Th>
            <Th>Tolerancia</Th>
            <Th>Tipo</Th>
          </tr>
        </thead>
        <tbody>
          {demoSchedules.map((s) => (
            <tr key={s.name}>
              <Td className="font-medium">{s.name}</Td>
              <Td className="tabular-nums">{s.hours}</Td>
              <Td>{s.days}</Td>
              <Td>{s.tolerance}</Td>
              <Td>
                {s.night ? (
                  <Badge tone="info" icon={<Moon aria-hidden="true" className="size-3.5" />}>
                    Cruza medianoche
                  </Badge>
                ) : (
                  <Badge>Diurno</Badge>
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
