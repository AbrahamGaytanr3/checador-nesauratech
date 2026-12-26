import Link from "next/link";
import { Badge, Card, CardDescription, CardTitle, EmptyState, Table, Td, Th } from "@/components/ui";
import { attendanceCodeUi, eventTypeLabel } from "@/lib/attendance/codes";
import type { RegisterAttendanceCode } from "@/lib/attendance/schemas";
import { addDays, formatTime, localDateKey } from "@/lib/attendance/format";
import { ATTENDANCE_METHOD_LABELS } from "@/lib/ops/daily";
import { hhmm, toLocalInputValue, todayKey } from "@/lib/ops/time";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { daysLabel, INCIDENT_STATUS_LABELS, INCIDENT_TYPE_LABELS, type IncidentType } from "@/lib/validation/ops";
import { AssignScheduleForm } from "@/components/ops/AssignScheduleForm";
import { EndAssignmentDialog, ManualEventDialog, ResolveIncidentDialog, VoidEventDialog } from "@/components/ops/OpsDialogs";

const HISTORY_DAYS = 31;

type Props = {
  employeeId: string;
  employeeName: string;
  branchId: string;
  timezone: string;
  isAdmin: boolean;
  /** Supervisor con alcance sobre el colaborador (o admin): puede corregir y atender. */
  canCorrect: boolean;
};

/**
 * Secciones operativas de la ficha (etapa 6A). Todo se lee con la sesión del usuario:
 * RLS limita lo que un supervisor ve, y las correcciones pasan por fn_correct_attendance.
 */
export async function EmployeeOpsSections(props: Props) {
  const { employeeId, employeeName, branchId, timezone, isAdmin, canCorrect } = props;
  const supabase = await createSupabaseServerClient();
  const today = todayKey(timezone);
  const since = addDays(today, -HISTORY_DAYS);

  const [assignRes, schedulesRes, eventsRes, attemptsRes, incidentsRes] = await Promise.all([
    supabase
      .from("employee_schedules")
      .select("id, schedule_id, effective_from, effective_to")
      .eq("employee_id", employeeId)
      .order("effective_from", { ascending: false }),
    supabase
      .from("schedules")
      .select("id, name, branch_id, start_time, end_time, days_of_week, active, is_special")
      .order("name"),
    supabase
      .from("attendance_events")
      .select("id, event_type, server_timestamp, timezone, method, status, reason, void_reason, distance_m, accuracy_m")
      .eq("employee_id", employeeId)
      .gte("server_timestamp", `${since}T00:00:00Z`)
      .order("server_timestamp", { ascending: false })
      .order("seq", { ascending: false })
      .limit(200),
    // Sin coordenadas: solo motivo, distancia y precisión.
    supabase
      .from("attendance_attempts")
      .select("id, created_at, event_type, reason_code, distance_m, accuracy_m")
      .eq("employee_id", employeeId)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("incidents")
      .select("id, type, status, incident_date, detail, resolution_note")
      .eq("employee_id", employeeId)
      .order("incident_date", { ascending: false })
      .limit(20),
  ]);

  const schedules = schedulesRes.data ?? [];
  const scheduleMap = new Map(schedules.map((s) => [s.id, s]));
  const assignable = schedules
    .filter((s) => s.active && !s.is_special && (!s.branch_id || s.branch_id === branchId))
    .map((s) => ({ id: s.id, label: `${s.name} · ${hhmm(s.start_time)}–${hhmm(s.end_time)} · ${daysLabel(s.days_of_week)}` }));
  const assignments = assignRes.data ?? [];
  const events = eventsRes.data ?? [];
  const attempts = attemptsRes.data ?? [];
  const incidents = incidentsRes.data ?? [];

  return (
    <>
      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>Horario asignado</CardTitle>
          <CardDescription>Puede tener varios horarios a la vez si sus días de la semana no se cruzan (por ejemplo, L–V y S–D). La base de datos valida los cruces.</CardDescription>
        </div>
        {assignments.length === 0 ? (
          <p className="text-ink-muted text-sm">Sin horario asignado: no se calculan retardos ni faltas.</p>
        ) : (
          <ul className="divide-line flex flex-col divide-y">
            {assignments.map((a) => {
              const s = scheduleMap.get(a.schedule_id);
              const current = a.effective_from <= today && (!a.effective_to || a.effective_to >= today);
              const label = s ? `${s.name} (${hhmm(s.start_time)}–${hhmm(s.end_time)})` : "Horario";
              return (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="text-sm">
                    <p className="font-medium">
                      {s ? (
                        <Link href={`/horarios/${s.id}`} className="text-primary hover:underline">
                          {label}
                        </Link>
                      ) : (
                        label
                      )}
                      {current && (
                        <Badge tone="success" className="ml-2">
                          Vigente
                        </Badge>
                      )}
                    </p>
                    <p className="text-ink-muted tabular-nums">
                      {a.effective_from} → {a.effective_to ?? "sin fin"}
                      {s && ` · ${daysLabel(s.days_of_week)}`}
                    </p>
                  </div>
                  {isAdmin && (!a.effective_to || a.effective_to >= today) && (
                    <EndAssignmentDialog
                      assignmentId={a.id}
                      summary={label}
                      minDate={a.effective_from}
                      defaultDate={a.effective_from > today ? a.effective_from : today}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {isAdmin && (
          <div className="border-line border-t pt-4">
            <p className="text-ink mb-3 text-sm font-semibold">Asignar horario</p>
            {assignable.length === 0 ? (
              <p className="text-ink-muted text-sm">
                No hay horarios activos para su sucursal. <Link href="/horarios/nuevo" className="text-primary hover:underline">Crea uno</Link>.
              </p>
            ) : (
              <AssignScheduleForm employeeId={employeeId} schedules={assignable} defaultFrom={today} />
            )}
          </div>
        )}
      </Card>

      <section aria-labelledby="asistencia-reciente" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="asistencia-reciente" className="text-ink text-lg font-semibold">
              Asistencia reciente
            </h2>
            <p className="text-ink-muted text-sm">
              Últimos {HISTORY_DAYS} días, incluidos los registros anulados. Hora local de la sucursal.
            </p>
          </div>
          {canCorrect && (
            <ManualEventDialog
              employeeId={employeeId}
              timezone={timezone}
              defaultLocal={toLocalInputValue(new Date(), timezone)}
            />
          )}
        </div>
        {events.length === 0 ? (
          <EmptyState title="Sin registros" description={`${employeeName} no tiene registros en este periodo.`} />
        ) : (
          <Table caption="Asistencia reciente">
            <thead>
              <tr>
                <Th>Fecha</Th>
                <Th>Hora</Th>
                <Th>Movimiento</Th>
                <Th>Método</Th>
                <Th>Estado</Th>
                {canCorrect && (
                  <Th>
                    <span className="sr-only">Acción</span>
                  </Th>
                )}
              </tr>
            </thead>
            <tbody>
              {events.map((e) => {
                const voided = e.status === "voided";
                const time = formatTime(e.server_timestamp, e.timezone);
                const date = localDateKey(e.server_timestamp, e.timezone);
                return (
                  <tr key={e.id} className={voided ? "text-ink-muted" : undefined}>
                    <Td className="tabular-nums whitespace-nowrap">{date}</Td>
                    <Td className={voided ? "tabular-nums line-through" : "tabular-nums"}>{time}</Td>
                    <Td>
                      {eventTypeLabel[e.event_type]}
                      {e.reason && !voided && <p className="text-ink-muted text-xs">Motivo: {e.reason}</p>}
                    </Td>
                    <Td className="whitespace-nowrap">{ATTENDANCE_METHOD_LABELS[e.method]}</Td>
                    <Td>
                      {voided ? (
                        <>
                          <Badge tone="danger">Anulado</Badge>
                          {e.void_reason && <p className="text-xs">Motivo: {e.void_reason}</p>}
                        </>
                      ) : (
                        <Badge tone={e.method === "manual" ? "info" : "success"}>
                          {e.method === "manual" ? "Manual" : "Aceptado"}
                        </Badge>
                      )}
                    </Td>
                    {canCorrect && (
                      <Td>
                        {!voided && (
                          <VoidEventDialog
                            eventId={e.id}
                            summary={`${eventTypeLabel[e.event_type]} del ${date} a las ${time}`}
                          />
                        )}
                      </Td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </section>

      <section aria-labelledby="intentos-rechazados" className="flex flex-col gap-3">
        <div>
          <h2 id="intentos-rechazados" className="text-ink text-lg font-semibold">
            Intentos rechazados
          </h2>
          <p className="text-ink-muted text-sm">Los 20 más recientes. No se muestran coordenadas.</p>
        </div>
        {attempts.length === 0 ? (
          <EmptyState title="Sin intentos rechazados" />
        ) : (
          <Table caption="Intentos rechazados">
            <thead>
              <tr>
                <Th>Fecha y hora</Th>
                <Th>Movimiento</Th>
                <Th>Motivo</Th>
                <Th>Distancia</Th>
                <Th>Precisión</Th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((a) => {
                const ui = attendanceCodeUi[a.reason_code as RegisterAttendanceCode];
                return (
                  <tr key={a.id}>
                    <Td className="tabular-nums whitespace-nowrap">
                      {localDateKey(a.created_at, timezone)} {formatTime(a.created_at, timezone)}
                    </Td>
                    <Td>{a.event_type ? eventTypeLabel[a.event_type] : "—"}</Td>
                    <Td>
                      <Badge tone={ui?.tone ?? "neutral"}>{ui?.title ?? a.reason_code}</Badge>
                    </Td>
                    <Td className="tabular-nums">{a.distance_m != null ? `${Math.round(a.distance_m)} m` : "—"}</Td>
                    <Td className="tabular-nums">{a.accuracy_m != null ? `±${Math.round(a.accuracy_m)} m` : "—"}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </section>

      <section aria-labelledby="incidencias-colaborador" className="flex flex-col gap-3">
        <h2 id="incidencias-colaborador" className="text-ink text-lg font-semibold">
          Incidencias
        </h2>
        {incidents.length === 0 ? (
          <EmptyState title="Sin incidencias" />
        ) : (
          <Table caption="Incidencias del colaborador">
            <thead>
              <tr>
                <Th>Fecha</Th>
                <Th>Tipo</Th>
                <Th>Detalle</Th>
                <Th>Estado</Th>
                {canCorrect && (
                  <Th>
                    <span className="sr-only">Acción</span>
                  </Th>
                )}
              </tr>
            </thead>
            <tbody>
              {incidents.map((i) => {
                const type = INCIDENT_TYPE_LABELS[i.type as IncidentType] ?? i.type;
                return (
                  <tr key={i.id}>
                    <Td className="tabular-nums whitespace-nowrap">{i.incident_date}</Td>
                    <Td>{type}</Td>
                    <Td className="text-ink-muted">
                      {i.detail ?? "—"}
                      {i.resolution_note && <p className="text-xs">Nota: {i.resolution_note}</p>}
                    </Td>
                    <Td>
                      <Badge tone={i.status === "open" ? "warning" : i.status === "resolved" ? "success" : "neutral"}>
                        {INCIDENT_STATUS_LABELS[i.status]}
                      </Badge>
                    </Td>
                    {canCorrect && (
                      <Td>
                        {i.status === "open" && (
                          <ResolveIncidentDialog incidentId={i.id} summary={`${type} del ${i.incident_date} · ${employeeName}`} />
                        )}
                      </Td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </section>
    </>
  );
}
