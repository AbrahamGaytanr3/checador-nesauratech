import { CalendarOff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import {
  AbsenceStatusBadge,
  DocumentLink,
  dateRangeText,
} from "@/components/absences/AbsenceBits";
import {
  CancelAbsenceDialog,
  DecideAbsenceDialog,
  RegisterAbsenceDialog,
} from "@/components/absences/AbsenceDialogs";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button, EmptyState, Label, Select, Spinner, Table, Td, Th } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { todayKey } from "@/lib/ops/time";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ABSENCE_STATUSES,
  ABSENCE_TYPE_LABELS,
  ABSENCE_TYPES,
  type AbsenceStatus,
  type AbsenceType,
} from "@/lib/validation/absences";

export const metadata: Metadata = { title: "Ausencias" };

const LIMIT = 200;
type SearchParams = Record<string, string | string[] | undefined>;

const first = (v: unknown) => (Array.isArray(v) ? v[0] : v === "" ? undefined : v);
const filtersSchema = z.object({
  estado: z.preprocess(first, z.enum([...ABSENCE_STATUSES, "todas"]).optional().catch(undefined)),
  tipo: z.preprocess(first, z.enum(ABSENCE_TYPES).optional().catch(undefined)),
});

async function AbsenceList({ sp }: { sp: SearchParams }) {
  const ctx = await requireManager();
  const f = filtersSchema.parse(sp);
  const estado = f.estado ?? "pending";
  const supabase = await createSupabaseServerClient();
  const today = todayKey(ctx.company.timezone);

  // RLS limita a la empresa y al alcance del supervisor.
  const [{ data: employees }, { data: branches }] = await Promise.all([
    supabase.from("employees").select("id, full_name, employee_code, branch_id, status").order("full_name"),
    supabase.from("branches").select("id, name"),
  ]);
  const branchName = new Map((branches ?? []).map((b) => [b.id, b.name]));
  const empMap = new Map((employees ?? []).map((e) => [e.id, e]));

  let q = supabase
    .from("absences")
    .select("id, employee_id, type, start_date, end_date, reason, status, document_path, self_requested, decision_note")
    .order("start_date", { ascending: false })
    .limit(LIMIT);
  if (estado !== "todas") q = q.eq("status", estado);
  if (f.tipo) q = q.eq("type", f.tipo);
  const { data, error } = await q;
  if (error) throw new Error(`No se pudieron cargar las ausencias: ${error.message}`);
  const absences = data ?? [];

  const activeEmployees = (employees ?? [])
    .filter((e) => e.status === "active")
    .map((e) => ({ id: e.id, label: `${e.full_name} (${e.employee_code}) · ${branchName.get(e.branch_id) ?? ""}` }));

  return (
    <>
      <PageHeader
        title="Ausencias"
        description="Vacaciones, permisos, incapacidades y faltas. Los días cubiertos no generan incidencias."
        actions={<RegisterAbsenceDialog employees={activeEmployees} today={today} />}
      />
      <form method="get" className="mb-6 grid grid-cols-2 items-end gap-3 md:grid-cols-4">
        <div>
          <Label htmlFor="f-estado">Estado</Label>
          <Select id="f-estado" name="estado" defaultValue={estado}>
            <option value="pending">Pendientes</option>
            <option value="approved">Aprobadas</option>
            <option value="rejected">Rechazadas</option>
            <option value="cancelled">Canceladas</option>
            <option value="todas">Todas</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="f-tipo">Tipo</Label>
          <Select id="f-tipo" name="tipo" defaultValue={f.tipo ?? ""}>
            <option value="">Todos</option>
            {ABSENCE_TYPES.map((t) => (
              <option key={t} value={t}>
                {ABSENCE_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
          <Link href="/ausencias" className="text-primary min-h-11 content-center text-sm font-medium hover:underline">
            Limpiar
          </Link>
        </div>
      </form>

      {absences.length === 0 ? (
        <EmptyState
          icon={<CalendarOff aria-hidden="true" className="size-6" />}
          title="Sin ausencias"
          description="No hay ausencias con estos filtros."
        />
      ) : (
        <>
          <Table caption="Ausencias">
            <thead>
              <tr>
                <Th>Colaborador</Th>
                <Th>Tipo</Th>
                <Th>Fechas</Th>
                <Th>Motivo</Th>
                <Th>Estado</Th>
                <Th>
                  <span className="sr-only">Acciones</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {absences.map((a) => {
                const e = empMap.get(a.employee_id);
                const type = ABSENCE_TYPE_LABELS[a.type as AbsenceType] ?? a.type;
                const status = a.status as AbsenceStatus;
                const summary = `${type} del ${dateRangeText(a.start_date, a.end_date)}${e ? ` · ${e.full_name}` : ""}`;
                const own = a.employee_id === ctx.employee?.id && !ctx.isAdmin;
                return (
                  <tr key={a.id}>
                    <Td>
                      {e ? (
                        <>
                          <Link href={`/personal/${e.id}`} className="text-primary font-medium hover:underline">
                            {e.full_name}
                          </Link>
                          <p className="text-ink-muted text-xs">{branchName.get(e.branch_id) ?? ""}</p>
                        </>
                      ) : (
                        "—"
                      )}
                    </Td>
                    <Td>
                      {type}
                      {a.self_requested && <p className="text-ink-muted text-xs">Solicitada por el colaborador</p>}
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums">{dateRangeText(a.start_date, a.end_date)}</Td>
                    <Td className="text-ink-muted">
                      {a.reason ?? "—"}
                      {a.decision_note && <p className="text-xs">Resolución: {a.decision_note}</p>}
                      {a.document_path && <DocumentLink absenceId={a.id} />}
                    </Td>
                    <Td>
                      <AbsenceStatusBadge status={status} />
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {status === "pending" && !own && (
                          <>
                            <DecideAbsenceDialog absenceId={a.id} approve summary={summary} />
                            <DecideAbsenceDialog absenceId={a.id} approve={false} summary={summary} />
                          </>
                        )}
                        {(status === "pending" || status === "approved") && (
                          <CancelAbsenceDialog absenceId={a.id} summary={summary} asManager />
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          {absences.length === LIMIT && (
            <p className="text-ink-muted mt-2 text-sm">Se muestran las {LIMIT} más recientes; usa los filtros para acotar.</p>
          )}
        </>
      )}
    </>
  );
}

export default function AusenciasPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<Spinner label="Cargando ausencias" />}>
      {searchParams.then((sp) => (
        <AbsenceList sp={sp} />
      ))}
    </Suspense>
  );
}
