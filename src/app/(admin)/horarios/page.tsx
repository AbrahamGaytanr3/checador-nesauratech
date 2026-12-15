import { CalendarClock, Moon, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, ButtonLink, EmptyState, Spinner, Table, Td, Th } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { hhmm, todayKey } from "@/lib/ops/time";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { daysLabel } from "@/lib/validation/ops";

export const metadata: Metadata = { title: "Horarios" };

async function ScheduleList() {
  const ctx = await requireManager();
  const supabase = await createSupabaseServerClient();
  const [schedulesRes, branchesRes, assignedRes] = await Promise.all([
    supabase
      .from("schedules")
      .select("id, name, branch_id, start_time, end_time, break_minutes, tolerance_minutes, days_of_week, crosses_midnight, active")
      .eq("is_special", false) // los turnos especiales de comisiones no se listan aquí
      .order("active", { ascending: false })
      .order("name"),
    supabase.from("branches").select("id, name"),
    // RLS: el supervisor solo ve asignaciones de su alcance.
    supabase.from("employee_schedules").select("schedule_id, effective_to"),
  ]);
  if (schedulesRes.error) throw new Error(`No se pudieron cargar los horarios: ${schedulesRes.error.message}`);
  const branchName = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
  const today = todayKey(ctx.company.timezone);
  const people = new Map<string, number>();
  for (const a of assignedRes.data ?? []) {
    if (a.effective_to && a.effective_to < today) continue;
    people.set(a.schedule_id, (people.get(a.schedule_id) ?? 0) + 1);
  }
  const schedules = schedulesRes.data ?? [];

  return (
    <>
      <PageHeader
        title="Horarios"
        description="Turnos, días laborales y tolerancias de entrada."
        actions={
          ctx.isAdmin && (
            <ButtonLink href="/horarios/nuevo">
              <Plus aria-hidden="true" className="size-5" />
              Nuevo horario
            </ButtonLink>
          )
        }
      />
      {schedules.length === 0 ? (
        <EmptyState
          icon={<CalendarClock aria-hidden="true" className="size-6" />}
          title="Aún no hay horarios"
          description="Crea un horario y asígnalo a tu personal para calcular retardos y faltas."
        />
      ) : (
        <Table caption="Horarios configurados">
          <thead>
            <tr>
              <Th>Nombre</Th>
              <Th>Horario</Th>
              <Th>Días</Th>
              <Th>Tolerancia</Th>
              <Th>Sucursal</Th>
              <Th>Personas</Th>
              <Th>Estado</Th>
            </tr>
          </thead>
          <tbody>
            {schedules.map((s) => (
              <tr key={s.id}>
                <Td className="font-medium">
                  <Link href={`/horarios/${s.id}`} className="text-primary hover:underline">
                    {s.name}
                  </Link>
                </Td>
                <Td className="whitespace-nowrap tabular-nums">
                  {hhmm(s.start_time)} – {hhmm(s.end_time)}
                  {s.crosses_midnight && (
                    <Badge tone="info" className="ml-2" icon={<Moon aria-hidden="true" className="size-3.5" />}>
                      Cruza medianoche
                    </Badge>
                  )}
                </Td>
                <Td>{daysLabel(s.days_of_week)}</Td>
                <Td className="whitespace-nowrap">{s.tolerance_minutes} min</Td>
                <Td>{s.branch_id ? (branchName.get(s.branch_id) ?? "—") : "Todas"}</Td>
                <Td className="tabular-nums">{people.get(s.id) ?? 0}</Td>
                <Td>
                  <Badge tone={s.active ? "success" : "neutral"}>{s.active ? "Activo" : "Desactivado"}</Badge>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}

export default function HorariosPage() {
  return (
    <Suspense fallback={<Spinner label="Cargando horarios" />}>
      <ScheduleList />
    </Suspense>
  );
}
