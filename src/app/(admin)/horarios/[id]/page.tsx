import { Moon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageHeader } from "@/components/layout/PageHeader";
import { ScheduleForm } from "@/components/ops/ScheduleForm";
import { StatusToggle } from "@/components/team/StatusToggle";
import { Alert, Badge, Card, CardDescription, CardTitle, EmptyState, Spinner, Table, Td, Th } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { setScheduleActiveAction } from "@/lib/ops/actions";
import { hhmm } from "@/lib/ops/time";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { daysLabel } from "@/lib/validation/ops";

export const metadata: Metadata = { title: "Horario" };

async function ScheduleDetail({ id, aviso }: { id: string; aviso?: string }) {
  const ctx = await requireManager();
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createSupabaseServerClient();
  const [scheduleRes, branchesRes, assignmentsRes] = await Promise.all([
    supabase
      .from("schedules")
      .select("id, name, branch_id, start_time, end_time, break_minutes, tolerance_minutes, days_of_week, crosses_midnight, active")
      .eq("id", id)
      .eq("is_special", false)
      .maybeSingle(),
    supabase.from("branches").select("id, name, status").order("name"),
    supabase
      .from("employee_schedules")
      .select("id, employee_id, effective_from, effective_to")
      .eq("schedule_id", id)
      .order("effective_from", { ascending: false }),
  ]);
  const s = scheduleRes.data;
  if (!s) notFound();
  const assignments = assignmentsRes.data ?? [];
  const employeeIds = [...new Set(assignments.map((a) => a.employee_id))];
  const { data: employees } = employeeIds.length
    ? await supabase.from("employees").select("id, full_name, employee_code").in("id", employeeIds)
    : { data: [] as Array<{ id: string; full_name: string; employee_code: string }> };
  const empMap = new Map((employees ?? []).map((e) => [e.id, e]));
  const branches = branchesRes.data ?? [];
  const branchOptions = branches.filter((b) => b.status === "active" || b.id === s.branch_id);

  return (
    <>
      <PageHeader
        title={s.name}
        description={`${hhmm(s.start_time)} – ${hhmm(s.end_time)} · ${daysLabel(s.days_of_week)}`}
      />
      <div className="grid max-w-3xl grid-cols-1 gap-6">
        {aviso === "creado" && <Alert tone="success">Horario creado. Ahora asígnalo desde la ficha de cada colaborador.</Alert>}
        {!s.active && <Alert tone="warning">Horario desactivado: no se puede asignar a nuevas personas.</Alert>}
        {s.crosses_midnight && (
          <p>
            <Badge tone="info" icon={<Moon aria-hidden="true" className="size-3.5" />}>
              Cruza medianoche: la salida es al día siguiente
            </Badge>
          </p>
        )}

        {ctx.isAdmin ? (
          <ScheduleForm
            branches={branchOptions}
            schedule={{
              id: s.id,
              name: s.name,
              branchId: s.branch_id ?? "",
              startTime: hhmm(s.start_time),
              endTime: hhmm(s.end_time),
              breakMinutes: String(s.break_minutes),
              toleranceMinutes: String(s.tolerance_minutes),
              days: s.days_of_week,
            }}
          />
        ) : (
          <Card>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-ink-muted">Descanso</dt>
              <dd>{s.break_minutes} min</dd>
              <dt className="text-ink-muted">Tolerancia</dt>
              <dd>{s.tolerance_minutes} min</dd>
            </dl>
            <p className="text-ink-muted mt-4 text-sm">Solo un administrador puede editar horarios.</p>
          </Card>
        )}

        <section aria-labelledby="asignados" className="flex flex-col gap-3">
          <h2 id="asignados" className="text-ink text-lg font-semibold">
            Personas con este horario
          </h2>
          {assignments.length === 0 ? (
            <EmptyState title="Sin asignaciones" description="Asigna este horario desde la ficha de cada colaborador en Personal." />
          ) : (
            <Table caption="Personas con este horario">
              <thead>
                <tr>
                  <Th>Colaborador</Th>
                  <Th>Desde</Th>
                  <Th>Hasta</Th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((a) => {
                  const e = empMap.get(a.employee_id);
                  return (
                    <tr key={a.id}>
                      <Td className="font-medium">
                        {e ? (
                          <Link href={`/personal/${e.id}`} className="text-primary hover:underline">
                            {e.full_name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </Td>
                      <Td className="tabular-nums">{a.effective_from}</Td>
                      <Td className="tabular-nums">{a.effective_to ?? "Sin fin"}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </section>

        {ctx.isAdmin && (
          <Card className="flex flex-col gap-4">
            <div>
              <CardTitle>{s.active ? "Desactivar horario" : "Reactivar horario"}</CardTitle>
              <CardDescription>Las asignaciones vigentes se conservan; no se borra nada.</CardDescription>
            </div>
            <StatusToggle
              id={s.id}
              active={s.active}
              action={setScheduleActiveAction}
              deactivateLabel="Desactivar horario"
              activateLabel="Reactivar horario"
              confirmTitle={`¿Desactivar “${s.name}”?`}
              confirmDescription="No se podrá asignar a nuevas personas."
            />
          </Card>
        )}
      </div>
    </>
  );
}

export default function HorarioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<Spinner label="Cargando horario" />}>
      {Promise.all([params, searchParams]).then(([{ id }, sp]) => (
        <ScheduleDetail id={id} aviso={typeof sp.aviso === "string" ? sp.aviso : undefined} />
      ))}
    </Suspense>
  );
}
