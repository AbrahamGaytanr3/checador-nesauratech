import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ScheduleForm } from "@/components/ops/ScheduleForm";
import { Spinner } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Nuevo horario" };

async function NewSchedule() {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data: branches } = await supabase.from("branches").select("id, name").eq("status", "active").order("name");
  return (
    <>
      <PageHeader title="Nuevo horario" description="Si la salida es igual o menor que la entrada, el turno cruza la medianoche." />
      <div className="max-w-2xl">
        <ScheduleForm branches={branches ?? []} />
      </div>
    </>
  );
}

export default function NuevoHorarioPage() {
  return (
    <Suspense fallback={<Spinner label="Cargando" />}>
      <NewSchedule />
    </Suspense>
  );
}
