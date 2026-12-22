import { Briefcase, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import {
  commissionPhase,
  CommissionPhaseBadge,
  rangeText,
  type CommissionPhase,
} from "@/components/commissions/CommissionBits";
import {
  CancelCommissionDialog,
  CancelCommissionGroupDialog,
  ClearCommissionShiftDialog,
  EditCommissionDatesDialog,
  EditCommissionShiftDialog,
  type ShiftValues,
  CreateCommissionDialog,
  ShareCommissionButton,
} from "@/components/commissions/CommissionDialogs";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, Button, EmptyState, Label, Select, Spinner, Table, Td, Th } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { todayKey } from "@/lib/ops/time";
import { daysLabel } from "@/lib/validation/ops";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Comisiones" };

const LIMIT = 200;
type SearchParams = Record<string, string | string[] | undefined>;

const first = (v: unknown) => (Array.isArray(v) ? v[0] : v === "" ? undefined : v);
const filtersSchema = z.object({
  estado: z.preprocess(
    first,
    z.enum(["vigentes", "terminadas", "canceladas", "todas"]).optional().catch(undefined),
  ),
});

async function CommissionList({ sp }: { sp: SearchParams }) {
  const ctx = await requireManager();
  const estado = filtersSchema.parse(sp).estado ?? "vigentes";
  const supabase = await createSupabaseServerClient();
  const today = todayKey(ctx.company.timezone);

  // RLS limita a la empresa y al alcance del supervisor.
  const [{ data: employees }, { data: branches }, { data: commissions, error }] = await Promise.all([
    supabase.from("employees").select("id, full_name, employee_code, branch_id, status").order("full_name"),
    supabase.from("branches").select("id, name"),
    supabase
      .from("commissions")
      .select(
        "id, employee_id, group_id, destination_name, dest_lat, dest_lng, radius_m, timezone, starts_on, ends_on, status, notes, cancel_reason, shift",
      )
      .order("starts_on", { ascending: false })
      .limit(LIMIT),
  ]);
  if (error) throw new Error(`No se pudieron cargar las comisiones: ${error.message}`);

  const branchName = new Map((branches ?? []).map((b) => [b.id, b.name]));
  const empMap = new Map((employees ?? []).map((e) => [e.id, e]));
  const rows = (commissions ?? []).map((c) => ({ ...c, phase: commissionPhase(c, todayKey(c.timezone)) }));
  const filtered = rows.filter((r) => {
    const live: CommissionPhase[] = ["scheduled", "in_progress"];
    if (estado === "vigentes") return live.includes(r.phase);
    if (estado === "terminadas") return r.phase === "finished";
    if (estado === "canceladas") return r.phase === "cancelled";
    return true;
  });

  // Turno especial de cada comisión (horario oculto en Horarios): se lee por su id guardado en `shift`.
  const shiftOf = (shift: unknown): string | null =>
    shift && typeof shift === "object" && "schedule_id" in shift ? String((shift as { schedule_id: unknown }).schedule_id) : null;
  const shiftIds = [...new Set(filtered.map((r) => shiftOf(r.shift)).filter((x): x is string => x !== null))];
  const { data: shiftSchedules } = shiftIds.length
    ? await supabase
        .from("schedules")
        .select("id, start_time, end_time, break_minutes, tolerance_minutes, days_of_week")
        .in("id", shiftIds)
    : { data: [] as never[] };
  const shiftMap = new Map((shiftSchedules ?? []).map((x) => [x.id, x]));

  // ¿Ya llegó? = existe un check_in aceptado en esa comisión (regla A).
  const ids = filtered.map((r) => r.id);
  const { data: arrivals } = ids.length
    ? await supabase
        .from("attendance_events")
        .select("commission_id")
        .in("commission_id", ids)
        .eq("event_type", "check_in")
        .eq("status", "accepted")
    : { data: [] as { commission_id: string | null }[] };
  const arrived = new Set((arrivals ?? []).map((a) => a.commission_id));

  const activeEmployees = (employees ?? [])
    .filter((e) => e.status === "active")
    .map((e) => ({ id: e.id, name: e.full_name, code: e.employee_code, branch: branchName.get(e.branch_id) ?? "" }));

  // Cuántas comisiones vigentes tiene cada grupo (para ofrecer "cancelar el grupo" y mostrar la etiqueta).
  const liveInGroup = new Map<string, number>();
  for (const r of rows) {
    if (r.group_id && (r.phase === "scheduled" || r.phase === "in_progress")) {
      liveInGroup.set(r.group_id, (liveInGroup.get(r.group_id) ?? 0) + 1);
    }
  }

  return (
    <>
      <PageHeader
        title="Comisiones"
        description="Personal que trabaja temporalmente fuera de su sucursal. Registra con GPS en el destino mientras dura la comisión."
        actions={
          <CreateCommissionDialog employees={activeEmployees} today={today} defaultTimezone={ctx.company.timezone} />
        }
      />
      <form method="get" className="mb-6 grid grid-cols-2 items-end gap-3 md:grid-cols-4">
        <div>
          <Label htmlFor="f-estado">Mostrar</Label>
          <Select id="f-estado" name="estado" defaultValue={estado}>
            <option value="vigentes">Vigentes y programadas</option>
            <option value="terminadas">Terminadas</option>
            <option value="canceladas">Canceladas</option>
            <option value="todas">Todas</option>
          </Select>
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
          <Link href="/comisiones" className="text-primary min-h-11 content-center text-sm font-medium hover:underline">
            Limpiar
          </Link>
        </div>
      </form>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Briefcase aria-hidden="true" className="size-6" />}
          title="Sin comisiones"
          description="No hay comisiones con este filtro."
        />
      ) : (
        <>
          <Table caption="Comisiones">
            <thead>
              <tr>
                <Th>Colaborador</Th>
                <Th>Destino</Th>
                <Th>Fechas</Th>
                <Th>Estado</Th>
                <Th>
                  <span className="sr-only">Acciones</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const e = empMap.get(c.employee_id);
                const summary = `${c.destination_name} del ${rangeText(c.starts_on, c.ends_on)}${e ? ` · ${e.full_name}` : ""}`;
                const live = c.phase === "scheduled" || c.phase === "in_progress";
                const sh = shiftMap.get(shiftOf(c.shift) ?? "");
                const shiftValues: ShiftValues | null = sh
                  ? {
                      startTime: sh.start_time.slice(0, 5),
                      endTime: sh.end_time.slice(0, 5),
                      breakMinutes: String(sh.break_minutes),
                      toleranceMinutes: String(sh.tolerance_minutes),
                      days: sh.days_of_week,
                    }
                  : null;
                return (
                  <tr key={c.id}>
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
                      <span className="inline-flex items-center gap-1 font-medium">
                        <MapPin aria-hidden="true" className="size-4" />
                        {c.destination_name}
                      </span>
                      <p className="text-ink-muted text-xs">Radio {c.radius_m} m · {c.timezone}</p>
                      {shiftValues && (
                        <p className="text-ink-muted text-xs">
                          Turno especial: {shiftValues.startTime}–{shiftValues.endTime} · {daysLabel(shiftValues.days)}
                        </p>
                      )}
                      {c.group_id && (liveInGroup.get(c.group_id) ?? 0) > 1 && (
                        <p className="text-ink-muted text-xs">Comisión en grupo: {liveInGroup.get(c.group_id)} colaboradores vigentes</p>
                      )}
                      {c.notes && <p className="text-ink-muted text-xs">{c.notes}</p>}
                      {c.cancel_reason && <p className="text-ink-muted text-xs">Cancelada: {c.cancel_reason}</p>}
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums">{rangeText(c.starts_on, c.ends_on)}</Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <CommissionPhaseBadge phase={c.phase} />
                        {c.phase !== "cancelled" && c.phase !== "scheduled" && (
                          <Badge tone={arrived.has(c.id) ? "success" : "warning"}>
                            {arrived.has(c.id) ? "Llegada registrada" : "Sin llegada"}
                          </Badge>
                        )}
                      </div>
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {live && e && (
                          <ShareCommissionButton
                            employeeName={e.full_name}
                            destinationName={c.destination_name}
                            startsOn={c.starts_on}
                            endsOn={c.ends_on}
                            lat={Number(c.dest_lat)}
                            lng={Number(c.dest_lng)}
                          />
                        )}
                        {live && (
                          <EditCommissionDatesDialog
                            commissionId={c.id}
                            summary={summary}
                            startsOn={c.starts_on}
                            endsOn={c.ends_on}
                            started={c.phase === "in_progress"}
                          />
                        )}
                        {live && <EditCommissionShiftDialog commissionId={c.id} summary={summary} current={shiftValues} />}
                        {live && shiftValues && <ClearCommissionShiftDialog commissionId={c.id} summary={summary} />}
                        {live && <CancelCommissionDialog commissionId={c.id} summary={summary} />}
                        {live && c.group_id && (liveInGroup.get(c.group_id) ?? 0) > 1 && (
                          <CancelCommissionGroupDialog
                            groupId={c.group_id}
                            count={liveInGroup.get(c.group_id) ?? 0}
                            summary={`${c.destination_name} del ${rangeText(c.starts_on, c.ends_on)}`}
                          />
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          {(commissions ?? []).length === LIMIT && (
            <p className="text-ink-muted mt-2 text-sm">Se muestran las {LIMIT} más recientes.</p>
          )}
        </>
      )}
    </>
  );
}

export default function ComisionesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<Spinner label="Cargando comisiones" />}>
      {searchParams.then((sp) => (
        <CommissionList sp={sp} />
      ))}
    </Suspense>
  );
}
