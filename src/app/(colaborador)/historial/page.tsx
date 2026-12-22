import { CalendarDays, History } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CollaboratorHeader } from "@/components/layout/CollaboratorHeader";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  Select,
  Spinner,
} from "@/components/ui";
import { eventTypeLabel } from "@/lib/attendance/codes";
import { formatDateLong, formatTime, localDateKey } from "@/lib/attendance/format";
import {
  HISTORY_PAGE_SIZE,
  historyFiltersSchema,
  historyHref,
  historyRange,
} from "@/lib/attendance/history";
import { parseMyAttendanceState } from "@/lib/attendance/schemas";
import { requireCollaboratorArea } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mi historial" };

type SearchParams = Record<string, string | string[] | undefined>;
const METHOD = { gps: "GPS", qr: "QR", gps_qr: "GPS + QR", manual: "Manual", remote: "Teletrabajo" } as const;

async function HistoryList({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireCollaboratorArea();
  const employeeId = ctx.employee!.id;
  const filters = historyFiltersSchema.parse(searchParams);
  const supabase = await createSupabaseServerClient();

  const stateRes = await supabase.rpc("fn_my_attendance_state");
  const state = parseMyAttendanceState(stateRes.data);
  const timeZone = state.success && state.data.ok ? state.data.timezone : ctx.company.timezone;
  const today = localDateKey(state.success && state.data.ok ? state.data.server_now : new Date(), timeZone);
  const range = historyRange(filters, today, timeZone);
  const offset = (filters.pagina - 1) * HISTORY_PAGE_SIZE;

  // RLS: el colaborador solo puede leer sus propios eventos; el filtro por employee_id es adicional.
  const { data, count, error } = await supabase
    .from("attendance_events")
    .select("id, event_type, server_timestamp, timezone, method, status, void_reason, reason", {
      count: "exact",
    })
    .eq("employee_id", employeeId)
    .gte("server_timestamp", range.from.toISOString())
    .lt("server_timestamp", range.to.toISOString())
    .order("server_timestamp", { ascending: false })
    .range(offset, offset + HISTORY_PAGE_SIZE - 1);

  if (error) throw new Error(`No se pudo cargar tu historial: ${error.message}`);
  const events = data ?? [];
  const pages = Math.max(1, Math.ceil((count ?? 0) / HISTORY_PAGE_SIZE));

  const days = new Map<string, typeof events>();
  for (const ev of events) {
    const key = localDateKey(ev.server_timestamp, ev.timezone);
    days.set(key, [...(days.get(key) ?? []), ev]);
  }

  return (
    <>
      <Card>
        <form method="get" action="/historial" className="grid grid-cols-1 gap-3">
          <div>
            <Label htmlFor="periodo">Periodo</Label>
            <Select id="periodo" name="periodo" defaultValue={filters.periodo}>
              <option value="semana">Esta semana</option>
              <option value="mes">Este mes</option>
              <option value="rango">Rango de fechas</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="desde">Desde</Label>
              <Input id="desde" name="desde" type="date" defaultValue={filters.desde ?? range.fromKey} />
            </div>
            <div>
              <Label htmlFor="hasta">Hasta</Label>
              <Input id="hasta" name="hasta" type="date" defaultValue={filters.hasta ?? range.toKey} />
            </div>
          </div>
          <p className="text-ink-muted text-xs">Las fechas solo se usan con “Rango de fechas”.</p>
          <Button type="submit" variant="outline" icon={<CalendarDays aria-hidden="true" className="size-5" />}>
            Ver
          </Button>
        </form>
      </Card>

      {range.error && <Alert tone="warning">{range.error}</Alert>}

      {events.length === 0 ? (
        <EmptyState
          icon={<History aria-hidden="true" className="size-6" />}
          title="Sin movimientos en este periodo"
          description="Cuando registres tu entrada aparecerá aquí."
        />
      ) : (
        [...days.entries()].map(([key, dayEvents]) => (
          <Card key={key}>
            <h2 className="mb-3 font-semibold first-letter:uppercase">
              {formatDateLong(dayEvents[0]!.server_timestamp, dayEvents[0]!.timezone)}
            </h2>
            <ol className="flex flex-col gap-3">
              {[...dayEvents].reverse().map((ev) => {
                const voided = ev.status === "voided";
                return (
                  <li key={ev.id} className="text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className={voided ? "text-ink-muted line-through" : undefined}>
                        {eventTypeLabel[ev.event_type]}
                      </span>
                      <span className="flex items-center gap-2">
                        {voided ? (
                          <Badge tone="danger">Anulado</Badge>
                        ) : (
                          <Badge tone="info">{METHOD[ev.method]}</Badge>
                        )}
                        <time
                          dateTime={ev.server_timestamp}
                          className={`font-medium tabular-nums ${voided ? "text-ink-muted line-through" : ""}`}
                        >
                          {formatTime(ev.server_timestamp, ev.timezone)}
                        </time>
                      </span>
                    </div>
                    {voided && ev.void_reason && (
                      <p className="text-ink-muted mt-0.5 text-xs">Motivo: {ev.void_reason}</p>
                    )}
                    {ev.method === "manual" && ev.reason && !voided && (
                      <p className="text-ink-muted mt-0.5 text-xs">Registro manual: {ev.reason}</p>
                    )}
                  </li>
                );
              })}
            </ol>
          </Card>
        ))
      )}

      {pages > 1 && (
        <nav aria-label="Paginación" className="flex items-center justify-between text-sm">
          {filters.pagina > 1 ? (
            <Link className="text-primary min-h-11 content-center font-semibold" href={historyHref(filters, filters.pagina - 1)}>
              ← Más recientes
            </Link>
          ) : (
            <span />
          )}
          <span className="text-ink-muted">
            {filters.pagina} / {pages}
          </span>
          {filters.pagina < pages ? (
            <Link className="text-primary min-h-11 content-center font-semibold" href={historyHref(filters, filters.pagina + 1)}>
              Anteriores →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}

export default function HistorialPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <>
      <CollaboratorHeader title="Mi historial">
        <p className="mt-1 text-sm text-blue-100">Tus movimientos, con la hora de tu sucursal.</p>
      </CollaboratorHeader>
      <div className="-mt-4 flex flex-col gap-4 px-4">
        <Suspense fallback={<Spinner label="Cargando historial" />}>
          {searchParams.then((sp) => (
            <HistoryList searchParams={sp} />
          ))}
        </Suspense>
      </div>
    </>
  );
}
