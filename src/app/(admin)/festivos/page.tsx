import { PartyPopper } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { dateRangeText } from "@/components/absences/AbsenceBits";
import { AddHolidayDialog, RemoveHolidayDialog } from "@/components/absences/AbsenceDialogs";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, Card, CardTitle, EmptyState, Spinner, Table, Td, Th } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { todayKey } from "@/lib/ops/time";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { inScope } from "@/lib/team/staff";

export const metadata: Metadata = { title: "Festivos" };

type SearchParams = Record<string, string | string[] | undefined>;
const yearSchema = z.preprocess(
  (v) => (Array.isArray(v) ? v[0] : v),
  z.coerce.number().int().min(2020).max(2100).optional().catch(undefined),
);

async function HolidayCalendar({ sp }: { sp: SearchParams }) {
  const ctx = await requireManager();
  const today = todayKey(ctx.company.timezone);
  const year = yearSchema.parse(sp.anio) ?? Number(today.slice(0, 4));
  const supabase = await createSupabaseServerClient();

  const [official, custom, branchRows] = await Promise.all([
    supabase.rpc("fn_official_holidays", { p_year: year }),
    supabase
      .from("branch_holidays")
      .select("id, branch_id, holiday_date, name")
      .gte("holiday_date", `${year}-01-01`)
      .lte("holiday_date", `${year}-12-31`)
      .order("holiday_date"),
    supabase.from("branches").select("id, name").order("name"),
  ]);
  if (official.error) throw new Error(`No se pudo calcular el calendario oficial: ${official.error.message}`);
  if (custom.error) throw new Error(`No se pudieron cargar los festivos: ${custom.error.message}`);

  const allBranches = branchRows.data ?? [];
  const branchName = new Map(allBranches.map((b) => [b.id, b.name]));
  const myBranches = inScope(allBranches, ctx.branchScope);
  const mine = new Set(myBranches.map((b) => b.id));
  const defaultDate = today.startsWith(String(year)) ? today : `${year}-01-02`;

  return (
    <>
      <PageHeader
        title="Festivos"
        description="Calendario oficial de México (Ley Federal del Trabajo, art. 74) y los días que su contrato marca como festivo."
        actions={<AddHolidayDialog branches={myBranches} canCompanyWide={ctx.isAdmin} defaultDate={defaultDate} />}
      />
      <nav aria-label="Año" className="mb-6 flex items-center gap-4 text-sm font-medium">
        <Link href={`/festivos?anio=${year - 1}`} className="text-primary min-h-11 content-center hover:underline">
          ← {year - 1}
        </Link>
        <span className="text-ink text-lg font-bold">{year}</span>
        <Link href={`/festivos?anio=${year + 1}`} className="text-primary min-h-11 content-center hover:underline">
          {year + 1} →
        </Link>
      </nav>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>Festivos oficiales</CardTitle>
          <p className="text-ink-muted mb-3 text-xs">Se calculan por regla; no se editan. Aplican a todas las sucursales.</p>
          <ul className="flex flex-col divide-y divide-line">
            {(official.data ?? []).map((h) => (
              <li key={h.holiday_date} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{h.name}</span>
                <time dateTime={h.holiday_date} className="font-medium tabular-nums">
                  {dateRangeText(h.holiday_date, h.holiday_date)}
                </time>
              </li>
            ))}
          </ul>
        </Card>

        <div>
          <h2 className="text-ink mb-2 text-lg font-semibold">Festivos propios</h2>
          {(custom.data ?? []).length === 0 ? (
            <EmptyState
              icon={<PartyPopper aria-hidden="true" className="size-6" />}
              title="Sin festivos propios en este año"
              description="Agrega los días que su contrato marca como descanso obligatorio."
            />
          ) : (
            <Table caption="Festivos propios">
              <thead>
                <tr>
                  <Th>Fecha</Th>
                  <Th>Nombre</Th>
                  <Th>Aplica a</Th>
                  <Th>
                    <span className="sr-only">Acción</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {(custom.data ?? []).map((h) => {
                  const canRemove = h.branch_id === null ? ctx.isAdmin : mine.has(h.branch_id);
                  return (
                    <tr key={h.id}>
                      <Td className="whitespace-nowrap tabular-nums">{dateRangeText(h.holiday_date, h.holiday_date)}</Td>
                      <Td>{h.name}</Td>
                      <Td>
                        <Badge tone="info">{h.branch_id ? (branchName.get(h.branch_id) ?? "Sucursal") : "Toda la empresa"}</Badge>
                      </Td>
                      <Td>
                        {canRemove && (
                          <RemoveHolidayDialog
                            holidayId={h.id}
                            summary={`${h.name} (${dateRangeText(h.holiday_date, h.holiday_date)})`}
                          />
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </div>
      </div>
    </>
  );
}

export default function FestivosPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<Spinner label="Cargando festivos" />}>
      {searchParams.then((sp) => (
        <HolidayCalendar sp={sp} />
      ))}
    </Suspense>
  );
}
