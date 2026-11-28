import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { BranchForm } from "@/components/team/BranchForm";
import { Spinner } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { METHOD_LABELS } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Nueva sucursal" };

async function NewBranch() {
  const ctx = await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("companies")
    .select("registration_method")
    .eq("id", ctx.company.id)
    .single();
  return (
    <BranchForm
      companyMethodLabel={data ? METHOD_LABELS[data.registration_method] : "—"}
    />
  );
}

export default function NuevaSucursalPage() {
  return (
    <>
      <PageHeader title="Nueva sucursal" description="Después podrás configurar su geocerca." />
      <div className="max-w-2xl">
        <Suspense fallback={<Spinner label="Cargando" />}>
          <NewBranch />
        </Suspense>
      </div>
    </>
  );
}
