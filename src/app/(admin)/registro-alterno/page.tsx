import { FilePenLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RegisterAlternativeDialog } from "@/components/jornada/CorrectionDialogs";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, EmptyState, Spinner, Table, Td, Th } from "@/components/ui";
import { eventTypeLabel } from "@/lib/attendance/codes";
import { formatDateLong, formatTime } from "@/lib/attendance/format";
import { requireManager } from "@/lib/auth/guards";
import { toLocalInputValue } from "@/lib/ops/time";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ALT_REASON_LABELS, type AltReason } from "@/lib/validation/jornada";

export const metadata: Metadata = { title: "Registro alterno" };

const LIMIT = 100;

async function AlternativeList() {
  const ctx = await requireManager();
  const supabase = await createSupabaseServerClient();

  // RLS limita a la empresa y al alcance del supervisor.
  const [{ data: employees }, { data: branches }, { data: events, error }] = await Promise.all([
    supabase.from("employees").select("id, full_name, employee_code, branch_id, status").order("full_name"),
    supabase.from("branches").select("id, name"),
    supabase
      .from("attendance_events")
      .select("id, employee_id, event_type, server_timestamp, received_at, timezone, alt_reason, reason, status")
      .eq("origin", "alternative")
      .order("received_at", { ascending: false, nullsFirst: false })
      .limit(LIMIT),
  ]);
  if (error) throw new Error(`No se pudieron cargar los registros alternos: ${error.message}`);

  const branchName = new Map((branches ?? []).map((b) => [b.id, b.name]));
  const empMap = new Map((employees ?? []).map((e) => [e.id, e]));
  const active = (employees ?? [])
    .filter((e) => e.status === "active")
    .map((e) => ({ id: e.id, label: `${e.full_name} (${e.employee_code}) · ${branchName.get(e.branch_id) ?? ""}` }));
  const rows = events ?? [];

  return (
    <>
      <PageHeader
        title="Registro alterno"
        description="Captura un movimiento que ocurrió pero no se pudo registrar (sin red, sin energía o falla del dispositivo). Se guarda con su hora original, hasta 31 días atrás."
        actions={<RegisterAlternativeDialog employees={active} nowLocal={toLocalInputValue(new Date(), ctx.company.timezone)} />}
      />
      {rows.length === 0 ? (
        <EmptyState
          icon={<FilePenLine aria-hidden="true" className="size-6" />}
          title="Sin registros alternos"
          description="Cuando captures uno, aparecerá aquí con su motivo."
        />
      ) : (
        <Table caption="Registros alternos">
          <thead>
            <tr>
              <Th>Colaborador</Th>
              <Th>Movimiento</Th>
              <Th>Hora original</Th>
              <Th>Motivo</Th>
              <Th>Capturado</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const e = empMap.get(r.employee_id);
              const voided = r.status === "voided";
              return (
                <tr key={r.id}>
                  <Td>
                    {e ? (
                      <Link href={`/personal/${e.id}`} className="text-primary font-medium hover:underline">
                        {e.full_name}
                      </Link>
                    ) : (
                      "—"
                    )}
                    {voided && (
                      <p className="mt-1">
                        <Badge tone="danger">Anulado</Badge>
                      </p>
                    )}
                  </Td>
                  <Td>{eventTypeLabel[r.event_type]}</Td>
                  <Td className="whitespace-nowrap">
                    <span className="first-letter:uppercase">{formatDateLong(r.server_timestamp, r.timezone)}</span>{" "}
                    <span className="font-medium tabular-nums">{formatTime(r.server_timestamp, r.timezone)}</span>
                  </Td>
                  <Td>
                    <Badge tone="info">{ALT_REASON_LABELS[r.alt_reason as AltReason] ?? "Alterno"}</Badge>
                    {r.reason && <p className="text-ink-muted mt-1 max-w-xs text-xs">{r.reason}</p>}
                  </Td>
                  <Td className="text-ink-muted whitespace-nowrap text-xs">
                    {r.received_at ? `${formatDateLong(r.received_at, r.timezone)} ${formatTime(r.received_at, r.timezone)}` : "—"}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </>
  );
}

export default function RegistroAlternoPage() {
  return (
    <Suspense fallback={<Spinner label="Cargando registros alternos" />}>
      <AlternativeList />
    </Suspense>
  );
}
