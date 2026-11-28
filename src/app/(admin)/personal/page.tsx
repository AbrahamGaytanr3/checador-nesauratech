import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { statusTone } from "@/components/layout/statusTone";
import { Badge, Button, Card, Field, Input, Select, Table, Td, Th } from "@/components/ui";
import { demoBranches, demoStaff } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Personal" };

export default function PersonalPage() {
  return (
    <>
      <PageHeader
        title="Personal"
        description="Colaboradores, cuentas e invitaciones."
        demo
        actions={
          <Button
            disabled
            title="Etapa 4B"
            icon={<UserPlus aria-hidden="true" className="size-5" />}
          >
            Agregar colaborador
          </Button>
        }
      />
      <Card className="mb-4 grid gap-4 sm:grid-cols-3">
        <Field label="Buscar">
          {(p) => <Input type="search" placeholder="Nombre o número" {...p} />}
        </Field>
        <Field label="Sucursal">
          {(p) => (
            <Select defaultValue="todas" {...p}>
              <option value="todas">Todas</option>
              {demoBranches.map((b) => (
                <option key={b.id}>{b.name}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Estado">
          {(p) => (
            <Select defaultValue="activos" {...p}>
              <option value="activos">Activos</option>
              <option value="invitados">Invitados</option>
              <option value="baja">Dados de baja</option>
            </Select>
          )}
        </Field>
      </Card>
      <Table caption="Colaboradores">
        <thead>
          <tr>
            <Th>Número</Th>
            <Th>Nombre</Th>
            <Th>Sucursal</Th>
            <Th>Rol</Th>
            <Th>Estado</Th>
          </tr>
        </thead>
        <tbody>
          {demoStaff.map((s) => (
            <tr key={s.code}>
              <Td className="tabular-nums">{s.code}</Td>
              <Td className="font-medium">{s.name}</Td>
              <Td>{s.branch}</Td>
              <Td>{s.role}</Td>
              <Td>
                <Badge tone={statusTone(s.status)}>{s.status}</Badge>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
