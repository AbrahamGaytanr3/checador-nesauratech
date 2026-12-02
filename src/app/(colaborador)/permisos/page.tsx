import { CalendarOff } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AbsenceStatusBadge, DocumentLink, dateRangeText } from "@/components/absences/AbsenceBits";
import { CancelAbsenceDialog, RequestAbsenceDialog } from "@/components/absences/AbsenceDialogs";
import { CollaboratorHeader } from "@/components/layout/CollaboratorHeader";
import { Card, EmptyState, Spinner } from "@/components/ui";
import { requireCollaboratorArea } from "@/lib/auth/guards";
import { addDays } from "@/lib/attendance/format";
import { todayKey } from "@/lib/ops/time";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ABSENCE_TYPE_LABELS, type AbsenceStatus, type AbsenceType } from "@/lib/validation/absences";

export const metadata: Metadata = { title: "Mis ausencias" };

async function MyAbsences() {
  const ctx = await requireCollaboratorArea();
  const today = todayKey(ctx.company.timezone);
  const supabase = await createSupabaseServerClient();

  // RLS: el colaborador solo lee sus propias ausencias; el filtro es adicional.
  const [{ data, error }, holidays] = await Promise.all([
    supabase
      .from("absences")
      .select("id, type, start_date, end_date, reason, status, document_path, decision_note")
      .eq("employee_id", ctx.employee!.id)
      .order("start_date", { ascending: false })
      .limit(50),
    supabase.rpc("fn_holidays_in_range", {
      p_branch_id: ctx.employee!.branchId,
      p_from: today,
      p_to: addDays(today, 120),
    }),
  ]);
  if (error) throw new Error(`No se pudieron cargar tus ausencias: ${error.message}`);
  const absences = data ?? [];
  const upcoming = (holidays.data ?? []).slice(0, 4);

  return (
    <div className="-mt-4 flex flex-col gap-4 px-4">
      <RequestAbsenceDialog today={today} />
      {upcoming.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold">Próximos festivos</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {upcoming.map((h) => (
              <li key={h.holiday_date} className="flex justify-between gap-2">
                <span>{h.name}</span>
                <time dateTime={h.holiday_date} className="font-medium tabular-nums">
                  {dateRangeText(h.holiday_date, h.holiday_date)}
                </time>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {absences.length === 0 ? (
        <EmptyState
          icon={<CalendarOff aria-hidden="true" className="size-6" />}
          title="Aún no tienes ausencias"
          description="Solicita vacaciones, permisos o registra una incapacidad con el botón de arriba."
        />
      ) : (
        absences.map((a) => {
          const type = ABSENCE_TYPE_LABELS[a.type as AbsenceType] ?? a.type;
          const status = a.status as AbsenceStatus;
          return (
            <Card key={a.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{type}</h2>
                  <p className="text-ink-muted text-sm tabular-nums">{dateRangeText(a.start_date, a.end_date)}</p>
                </div>
                <AbsenceStatusBadge status={status} />
              </div>
              {a.reason && <p className="mt-2 text-sm">{a.reason}</p>}
              {a.decision_note && <p className="text-ink-muted mt-1 text-xs">Respuesta: {a.decision_note}</p>}
              {a.document_path && <DocumentLink absenceId={a.id} />}
              {status === "pending" && (
                <div className="mt-2">
                  <CancelAbsenceDialog
                    absenceId={a.id}
                    summary={`${type} del ${dateRangeText(a.start_date, a.end_date)}`}
                    asManager={false}
                  />
                </div>
              )}
            </Card>
          );
        })
      )}
    </div>
  );
}

export default function PermisosPage() {
  return (
    <>
      <CollaboratorHeader title="Mis ausencias" />
      <Suspense fallback={<Spinner label="Cargando tus ausencias" />}>
        <MyAbsences />
      </Suspense>
    </>
  );
}
