import { UserPlus, Users } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, Button, EmptyState, Spinner, Table, Td, Th } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Personal" };

const statusLabel = { active: "Activo", inactive: "Dado de baja" } as const;

async function StaffTable() {
  await requireManager();
  const supabase = await createSupabaseServerClient();
  // RLS limita la lista a la empresa (y a la sucursal, para supervisores de sucursal).
  const [employeesRes, branchesRes] = await Promise.all([
    supabase
      .from("employees")
      .select("id, employee_code, full_name, email, branch_id, status")
      .order("full_name"),
    supabase.from("branches").select("id, name"),
  ]);

  if (employeesRes.error) {
    throw new Error(`No se pudo cargar el personal: ${employeesRes.error.message}`);
  }
  const branchName = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
  const employees = employeesRes.data ?? [];

  if (employees.length === 0) {
    return (
      <EmptyState
        icon={<Users aria-hidden="true" className="size-6" />}
        title="Aún no hay colaboradores"
        description="Cuando des de alta a tu personal aparecerá aquí. El alta e invitaciones llegan en la siguiente etapa."
      />
    );
  }

  return (
    <Table caption="Colaboradores">
      <thead>
        <tr>
          <Th>Número</Th>
          <Th>Nombre</Th>
          <Th>Correo</Th>
          <Th>Sucursal</Th>
          <Th>Estado</Th>
        </tr>
      </thead>
      <tbody>
        {employees.map((e) => (
          <tr key={e.id}>
            <Td className="tabular-nums">{e.employee_code}</Td>
            <Td className="font-medium">{e.full_name}</Td>
            <Td>{e.email ?? "—"}</Td>
            <Td>{branchName.get(e.branch_id) ?? "—"}</Td>
            <Td>
              <Badge tone={e.status === "active" ? "success" : "neutral"}>
                {statusLabel[e.status]}
              </Badge>
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export default function PersonalPage() {
  return (
    <>
      <PageHeader
        title="Personal"
        description="Colaboradores de tu empresa."
        actions={
          <Button
            disabled
            title="Etapa 4B"
            icon={<UserPlus aria-hidden="true" className="size-5" />}
          >
            Agregar colaborador (etapa 4B)
          </Button>
        }
      />
      <Suspense fallback={<Spinner label="Cargando personal" />}>
        <StaffTable />
      </Suspense>
    </>
  );
}
