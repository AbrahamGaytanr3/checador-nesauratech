import { ArrowRight, Moon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { AutoRefresh } from "@/components/ops/AutoRefresh";
import { Badge, Button, Card, CardTitle, EmptyState, Input, Label, Spinner, Table, Td, Th } from "@/components/ui";
import { addDays, formatDateLong, formatTime, startOfLocalDay } from "@/lib/attendance/format";
import { requireManager } from "@/lib/auth/guards";
import { ATTENDANCE_METHOD_LABELS, DAY_STATE_UI, parseDailyRows, summarize, type DailyRow } from "@/lib/ops/daily";
import { hhmm, todayKey } from "@/lib/ops/time";
import { SPECIAL_DAY_LABELS } from "@/lib/validation/absences";
import { inScope } from "@/lib/team/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DAY_LABELS, panelParamsSchema } from "@/lib/validation/ops";

export const metadata: Metadata = { title: "Panel de control" };

type SearchParams = Record<string, string | string[] | undefined>;

function isoDow(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number) as [number, number, number];
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 0 ? 7 : dow;
}

function WeekChart({ days }: { days: Array<{ date: string; present: number }> }) {
  const max = Math.max(...days.map((d) => d.present), 1);
  const label = (d: string) => DAY_LABELS[isoDow(d)] ?? d;
  return (
    <figure>
      <svg viewBox="0 0 280 130" role="img" aria-labelledby="grafica-semana" className="h-44 w-full">
        <title id="grafica-semana">
          {`Personas presentes por día: ${days.map((d) => `${label(d.date)} ${d.date.slice(8)}: ${d.present}`).join(", ")}`}
        </title>
        {days.map((d, i) => {
          const h = (d.present / max) * 80;
          return (
            <g key={d.date}>
              <rect
                x={10 + i * 38}
                y={100 - h}
                width={24}
                height={Math.max(h, 1)}
                rx={4}
                className={i === days.length - 1 ? "fill-primary" : "fill-primary/40"}
              />
              <text x={22 + i * 38} y={96 - h} textAnchor="middle" className="fill-ink text-[10px] font-semibold">
                {d.present}
              </text>
              <text x={22 + i * 38} y={114} textAnchor="middle" className="fill-ink-muted text-[10px]">
                {label(d.date)}
              </text>
              <text x={22 + i * 38} y={126} textAnchor="middle" className="fill-ink-muted text-[9px]">
                {d.date.slice(8)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="text-ink-muted text-xs">Personas con entrada registrada, últimos 7 días.</figcaption>
    </figure>
  );
}

/** Tenía horario, ya pasó su hora de entrada y no ha registrado. */
function overdue(r: DailyRow, now: number): boolean {
  return !r.check_in_id && !!r.expected_start && new Date(r.expected_start).getTime() < now;
}

function scheduleText(r: DailyRow): string {
  if (!r.schedule_id) return "Sin horario";
  return `${hhmm(r.start_time)} – ${hhmm(r.end_time)}`;
}

async function Panel({ sp }: { sp: SearchParams }) {
  const ctx = await requireManager();
  const params = panelParamsSchema.parse(sp);
  const supabase = await createSupabaseServerClient();

  const { data: branchRows } = await supabase.from("branches").select("id, name, timezone").order("name");
  const branches = inScope(branchRows ?? [], ctx.branchScope);
  const branch = params.sucursal ? branches.find((b) => b.id === params.sucursal) : undefined;
  // Los indicadores del día se calculan en la zona de la sucursal elegida (RN-05).
  const tz = branch?.timezone ?? ctx.company.timezone;
  const today = todayKey(tz);
  const date = params.fecha && params.fecha <= today ? params.fecha : today;
  const branchId = branch?.id ?? null;

  const week = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  const [results, specialRes] = await Promise.all([
    Promise.all(
      week.map((d) => supabase.rpc("fn_daily_attendance", { p_date: d, p_branch_id: branchId ?? undefined })),
    ),
    // Festivos y ausencias aprobadas del día elegido (no son faltas ni incidencias).
    supabase.rpc("fn_absence_report", { p_from: date, p_to: date, p_branch_id: branchId ?? undefined }),
  ]);
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(`No se pudo cargar la asistencia: ${failed.error.message}`);
  if (specialRes.error) throw new Error(`No se pudieron cargar los días especiales: ${specialRes.error.message}`);
  const special = new Map((specialRes.data ?? []).map((s) => [s.employee_id, s]));
  const perDay = results.map((r) => parseDailyRows(r.data));
  const rows = perDay[perDay.length - 1] ?? [];
  const summary = summarize(rows, new Set(special.keys()));
  const openIncidents = rows.reduce((n, r) => n + r.open_incidents, 0);
  const weekData = week.map((d, i) => ({ date: d, present: summarize(perDay[i] ?? []).present }));

  const kpis = [
    { label: "Personal activo", value: summary.active },
    { label: "Presentes", value: summary.present },
    { label: "En descanso", value: summary.onBreak },
    { label: "Retardos", value: summary.late },
    { label: "Sin registro", value: summary.missing, hint: "Con horario, sin festivo ni ausencia" },
    { label: "Incidencias abiertas", value: openIncidents, href: "/incidencias" },
  ];
  const isToday = date === today;
  const now = new Date().getTime();

  return (
    <>
      <PageHeader
        title="Panel de control"
        description={`${branch ? branch.name : "Todas las sucursales"} · ${formatDateLong(startOfLocalDay(date, tz).getTime() + 12 * 3600_000, tz)}`}
        actions={<AutoRefresh updatedAt={formatTime(new Date(), tz)} />}
      />
      <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
        {branch && <input type="hidden" name="sucursal" value={branch.id} />}
        <div>
          <Label htmlFor="fecha-panel">Fecha</Label>
          <Input id="fecha-panel" type="date" name="fecha" max={today} defaultValue={date} />
        </div>
        <Button type="submit" variant="outline">
          Ver día
        </Button>
        {!isToday && (
          <Link
            href={branch ? `/panel?sucursal=${branch.id}` : "/panel"}
            className="text-primary min-h-11 content-center text-sm font-medium hover:underline"
          >
            Volver a hoy
          </Link>
        )}
      </form>

      <ul className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((k) => (
          <li key={k.label}>
            <Card className="h-full p-4">
              <p className="text-ink-muted text-sm">{k.label}</p>
              <p className="text-primary-dark mt-1 text-3xl font-bold tabular-nums">{k.value}</p>
              {k.hint && <p className="text-ink-muted text-xs">{k.hint}</p>}
              {k.href && (
                <Link href={k.href} className="text-primary mt-1 inline-flex items-center gap-1 text-xs font-medium hover:underline">
                  Ver <ArrowRight aria-hidden="true" className="size-3" />
                </Link>
              )}
            </Card>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          {rows.length === 0 ? (
            <EmptyState title="Sin personal activo" description="No hay colaboradores activos en esta sucursal o en tu alcance." />
          ) : (
            <Table caption="Asistencia del día">
              <thead>
                <tr>
                  <Th>Colaborador</Th>
                  <Th>Horario</Th>
                  <Th>Entrada</Th>
                  <Th>Estado</Th>
                  <Th>Método</Th>
                  <Th>
                    <span className="sr-only">Acción</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const ui = DAY_STATE_UI[r.state];
                  const day = special.get(r.employee_id);
                  const covered = !!day && !r.check_in_id;
                  return (
                    <tr key={r.employee_id}>
                      <Td>
                        <p className="font-medium">{r.full_name}</p>
                        {!branch && <p className="text-ink-muted text-xs">{r.branch_name}</p>}
                      </Td>
                      <Td className="whitespace-nowrap tabular-nums">
                        {scheduleText(r)}
                        {r.crosses_midnight && (
                          <Moon aria-label="Cruza medianoche" className="text-primary ml-1 inline size-4" />
                        )}
                      </Td>
                      <Td className="whitespace-nowrap tabular-nums">
                        {r.check_in_at ? formatTime(r.check_in_at, r.timezone) : "—"}
                        {r.is_late && (
                          <Badge tone="warning" className="ml-2">
                            Retardo {r.late_minutes} min
                          </Badge>
                        )}
                        {r.off_schedule && (
                          <Badge tone="info" className="ml-2">
                            Fuera de horario
                          </Badge>
                        )}
                      </Td>
                      <Td>
                        {covered ? (
                          <Badge tone="info">{SPECIAL_DAY_LABELS[day.kind] ?? day.kind}</Badge>
                        ) : (
                          <Badge tone={overdue(r, now) ? "danger" : ui.tone}>{ui.label}</Badge>
                        )}
                        {day && r.check_in_id && (
                          <Badge tone="warning" className="mt-1">
                            Trabajó en {(SPECIAL_DAY_LABELS[day.kind] ?? day.kind).toLowerCase()}
                          </Badge>
                        )}
                      </Td>
                      <Td className="whitespace-nowrap">
                        {r.check_in_method ? ATTENDANCE_METHOD_LABELS[r.check_in_method] : "—"}
                      </Td>
                      <Td>
                        <Link
                          href={`/personal/${r.employee_id}`}
                          className="text-primary text-sm font-medium whitespace-nowrap hover:underline"
                        >
                          Ver detalle<span className="sr-only"> de {r.full_name}</span>
                        </Link>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </div>
        <Card>
          <CardTitle>Asistencia de la semana</CardTitle>
          <WeekChart days={weekData} />
        </Card>
      </div>
    </>
  );
}

export default function PanelPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<Spinner label="Cargando panel" />}>
      {searchParams.then((sp) => (
        <Panel sp={sp} />
      ))}
    </Suspense>
  );
}
