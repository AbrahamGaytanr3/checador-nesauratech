import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmployeeForm } from "@/components/team/EmployeeForm";
import { Alert, Spinner } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Agregar colaborador" };

async function NewEmployee() {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("branches")
    .select("id, name")
    .eq("status", "active")
    .order("name");
  const branches = data ?? [];
  if (branches.length === 0) {
    return <Alert tone="warning">Primero crea o reactiva una sucursal.</Alert>;
  }
  return <EmployeeForm branches={branches} />;
}

export default function NuevoColaboradorPage() {
  return (
    <>
      <PageHeader
        title="Agregar colaborador"
        description="Dalo de alta y, si quieres, envíale la invitación para crear su contraseña."
      />
      <div className="max-w-2xl">
        <Suspense fallback={<Spinner label="Cargando" />}>
          <NewEmployee />
        </Suspense>
      </div>
    </>
  );
}
