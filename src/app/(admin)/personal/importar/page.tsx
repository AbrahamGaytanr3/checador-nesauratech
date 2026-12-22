import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ImportEmployees } from "@/components/team/ImportEmployees";
import { Spinner } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Importar colaboradores" };

async function ImportGate() {
  await requireAdmin();
  return (
    <>
      <PageHeader
        title="Importar colaboradores"
        description="Carga tu lista completa de una vez en lugar de registrar uno por uno."
      />
      <ImportEmployees />
    </>
  );
}

export default function ImportarPage() {
  return (
    <Suspense fallback={<Spinner label="Cargando" />}>
      <ImportGate />
    </Suspense>
  );
}
