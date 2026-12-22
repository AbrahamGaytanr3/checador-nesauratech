import { Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { DecideCorrectionDialog } from "@/components/jornada/CorrectionDialogs";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, Button, EmptyState, Label, Select, Spinner, Table, Td, Th } from "@/components/ui";
import { eventTypeLabel } from "@/lib/attendance/codes";
import { formatTime } from "@/lib/attendance/format";
import { requireManager } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CORRECTION_KIND_LABELS, type CorrectionKind } from "@/lib/validation/jornada";

export const metadata: Metadata = { title: "Solicitudes de corrección" };

const LIMIT = 200;
type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: unknown) => (Array.isArray(v) ? v[0] : v === "" ? undefined : v);
const filtersSchema = z.object({
  estado: z.preprocess(first, z.enum(["pending", "approved", "rejected", "todas"]).optional().catch(undefined)),
});

const STATUS = {
  pending: { label: "Pendiente", tone: "warning" },
  approved: { label: "Aprobada", tone: "success" },
  rejected: { label: "Rechazada", tone: "danger" },
} as const;

const dateText = (key: string) => key.split("-").reverse().join("/");

async function RequestList({ sp }: { sp: SearchParams }) {
  await requireManager();
  const estado = filtersSchema.parse(sp).estado ?? "pending";
  const supabase = await createSupabaseServerClient();

  // RLS: el administrador ve toda la empresa; el supervisor, solo su sucursal.
  let q = supabase
    .from("attendance_correction_requests")
    .select("id, employee_id, event_id, work_date, kind, proposed_event_type, proposed_timestamp, reason, status, decision_note, created_at")
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (estado !== "todas") q = q.eq("status", estado);

  const [{ data: requests, error }, { data: employees }, { data: branches }] = await Promise.all([
    q,
    supabase.from("employees").select("id, full_name, employee_code, branch_id"),
    supabase.from("branches").select("id, name, timezone"),
  ]);
  if (error) throw new Error(`No se pudieron cargar las solicitudes: ${error.message}`);

  const empMap = new Map((employees ?? []).map((e) => [e.id, e]));
  const branchMap = new Map((branches ?? []).map((b) => [b.id, b]));
  const rows = requests ?? [];

  // Registro que se quiere anular o aclarar.
  const eventIds = [...new Set(rows.map((r) => r.event_id).filter((x): x is string => x !== null))];
  const { data: events } = eventIds.length
    ? await supabase.from("attendance_events").select("id, event_type, server_timestamp, timezone").in("id", eventIds)
    : { data: [] as { id: string; event_type: keyof typeof eventTypeLabel; server_timestamp: string; timezone: string }[] };
  const eventMap = new Map((events ?? []).map((e) => [e.id, e]));

  return (
    <>
      <PageHeader
        title="Solicitudes de corrección"
        description="Peticiones de los colaboradores para aclarar, anular o agregar un registro de sus últimos 15 días. Nada cambia hasta que apruebes."
      />
      <form method="get" className="mb-6 grid grid-cols-2 items-end gap-3 md:grid-cols-4">
        <div>
          <Label htmlFor="f-estado">Mostrar</Label>
          <Select id="f-estado" name="estado" defaultValue={estado}>
            <option value="pending">Pendientes</option>
            <option value="approved">Aprobadas</option>
            <option value="rejected">Rechazadas</option>
            <option value="todas">Todas</option>
          </Select>
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
          <Link href="/solicitudes" className="text-primary min-h-11 content-center text-sm font-medium hover:underline">
            Limpiar
          </Link>
        </div>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Inbox aria-hidden="true" className="size-6" />}
          title="Sin solicitudes"
          description={estado === "pending" ? "No hay solicitudes pendientes." : "No hay solicitudes con este filtro."}
        />
      ) : (
        <>
          <Table caption="Solicitudes de corrección">
            <thead>
              <tr>
                <Th>Colaborador</Th>
                <Th>Día</Th>
                <Th>Solicitud</Th>
                <Th>Motivo</Th>
                <Th>Estado</Th>
                <Th>
                  <span className="sr-only">Acciones</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const e = empMap.get(r.employee_id);
                const branch = e ? branchMap.get(e.branch_id) : undefined;
                const ev = r.event_id ? eventMap.get(r.event_id) : undefined;
                const st = STATUS[r.status as keyof typeof STATUS] ?? STATUS.pending;
                const kind = r.kind as CorrectionKind;
                let detail = "";
                if (ev) detail = `${eventTypeLabel[ev.event_type]} de las ${formatTime(ev.server_timestamp, ev.timezone)}`;
                if (kind === "add" && r.proposed_event_type && r.proposed_timestamp) {
                  detail = `${eventTypeLabel[r.proposed_event_type]} a las ${formatTime(r.proposed_timestamp, branch?.timezone ?? "America/Mexico_City")}`;
                }
                const summary = `${e?.full_name ?? "Colaborador"} · ${CORRECTION_KIND_LABELS[kind] ?? r.kind} del ${dateText(r.work_date)}`;
                return (
                  <tr key={r.id}>
                    <Td>
                      {e ? (
                        <>
                          <Link href={`/personal/${e.id}`} className="text-primary font-medium hover:underline">
                            {e.full_name}
                          </Link>
                          <p className="text-ink-muted text-xs">{branch?.name ?? ""}</p>
                        </>
                      ) : (
                        "—"
                      )}
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums">{dateText(r.work_date)}</Td>
                    <Td>
                      <span className="font-medium">{CORRECTION_KIND_LABELS[kind] ?? r.kind}</span>
                      {detail && <p className="text-ink-muted text-xs">{detail}</p>}
                    </Td>
                    <Td className="max-w-xs">
                      <p className="text-sm">{r.reason}</p>
                      {r.decision_note && <p className="text-ink-muted mt-1 text-xs">Respuesta: {r.decision_note}</p>}
                    </Td>
                    <Td>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </Td>
                    <Td>
                      {r.status === "pending" && (
                        <div className="flex flex-wrap gap-1">
                          <DecideCorrectionDialog requestId={r.id} approve summary={summary} />
                          <DecideCorrectionDialog requestId={r.id} approve={false} summary={summary} />
                        </div>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          {rows.length === LIMIT && <p className="text-ink-muted mt-2 text-sm">Se muestran las {LIMIT} más recientes.</p>}
        </>
      )}
    </>
  );
}

export default function SolicitudesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<Spinner label="Cargando solicitudes" />}>
      {searchParams.then((sp) => (
        <RequestList sp={sp} />
      ))}
    </Suspense>
  );
}
