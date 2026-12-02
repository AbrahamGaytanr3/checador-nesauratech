import { Download, FileSpreadsheet, FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, buttonClasses, Button, EmptyState, Input, Label, Select, Spinner, Table, Td, Th } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { buildReport } from "@/lib/reports/build";
import {
  PERIOD_LABELS,
  PERIODS,
  REPORT_LABELS,
  REPORT_TYPES,
  reportFiltersSchema,
} from "@/lib/reports/filters";
import { inScope } from "@/lib/team/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { INCIDENT_TYPE_LABELS, INCIDENT_TYPES } from "@/lib/validation/ops";

export const metadata: Metadata = { title: "Reportes" };

const SHOW_ROWS = 500;
type SearchParams = Record<string, string | string[] | undefined>;

async function Reports({ sp }: { sp: SearchParams }) {
  const ctx = await requireManager();
  const filters = reportFiltersSchema.parse(sp);
  const reporte = filters.reporte ?? "diario";
  const periodo = filters.periodo ?? "semana";
  const supabase = await createSupabaseServerClient();

  const [{ data: branchRows }, { data: employeeRows }] = await Promise.all([
    supabase.from("branches").select("id, name").order("name"),
    supabase.from("employees").select("id, full_name, branch_id").order("full_name"),
  ]);
  const branches = inScope(branchRows ?? [], ctx.branchScope);
  const branchIds = new Set(branches.map((b) => b.id));
  const employees = (employeeRows ?? []).filter((e) => branchIds.has(e.branch_id));

  const built = await buildReport(supabase, ctx, filters, [reporte]);
  const table = built.error === undefined ? built.tables[reporte] : null;

  const exportParams = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...filters, reporte, periodo })) if (v) exportParams.set(k, String(v));
  const href = (formato: "xlsx" | "csv") => `/api/reportes/export?${exportParams.toString()}&formato=${formato}`;

  return (
    <>
      <PageHeader title="Reportes" description="Asistencia por periodo, sucursal y colaborador." />
      <form method="get" className="mb-6 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label htmlFor="f-reporte">Reporte</Label>
          <Select id="f-reporte" name="reporte" defaultValue={reporte}>
            {REPORT_TYPES.map((r) => (
              <option key={r} value={r}>
                {REPORT_LABELS[r]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="f-periodo">Periodo</Label>
          <Select id="f-periodo" name="periodo" defaultValue={periodo}>
            {PERIODS.map((p) => (
              <option key={p} value={p}>
                {PERIOD_LABELS[p]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="f-desde">Desde (rango)</Label>
          <Input id="f-desde" type="date" name="desde" defaultValue={filters.desde ?? ""} />
        </div>
        <div>
          <Label htmlFor="f-hasta">Hasta (rango)</Label>
          <Input id="f-hasta" type="date" name="hasta" defaultValue={filters.hasta ?? ""} />
        </div>
        <div>
          <Label htmlFor="f-sucursal">Sucursal</Label>
          <Select id="f-sucursal" name="sucursal" defaultValue={filters.sucursal ?? ""}>
            <option value="">Todas</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="f-colaborador">Colaborador</Label>
          <Select id="f-colaborador" name="colaborador" defaultValue={filters.colaborador ?? ""}>
            <option value="">Todos</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.full_name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="f-tipo">Tipo de incidencia</Label>
          <Select id="f-tipo" name="tipo" defaultValue={filters.tipo ?? ""}>
            <option value="">Todos</option>
            {INCIDENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {INCIDENT_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex gap-2">
          <Button type="submit">Generar</Button>
          <Link href="/reportes" className="text-primary min-h-11 content-center text-sm font-medium hover:underline">
            Limpiar
          </Link>
        </div>
      </form>

      {built.error !== undefined ? (
        <Alert tone="danger">{built.error}</Alert>
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-ink-muted text-sm">{built.filtersLine}</p>
            <div className="flex flex-wrap gap-2">
              <a href={href("xlsx")} download className={buttonClasses("outline", "md")}>
                <FileSpreadsheet aria-hidden="true" className="size-5" />
                Exportar a Excel
              </a>
              <a href={href("csv")} download className={buttonClasses("ghost", "md")}>
                <FileText aria-hidden="true" className="size-5" />
                CSV
              </a>
            </div>
          </div>
          {built.truncated && (
            <Alert tone="warning">El reporte superó el límite de filas y está incompleto. Acota el periodo o los filtros.</Alert>
          )}
          {table && table.rows.length === 0 ? (
            <EmptyState
              icon={<Download aria-hidden="true" className="size-6" />}
              title="Sin registros"
              description="No hay datos con estos filtros. El Excel incluye las tres hojas (vacías si no hay datos)."
            />
          ) : (
            table && (
              <>
                <Table caption={table.name}>
                  <thead>
                    <tr>
                      {table.columns.map((c) => (
                        <Th key={c.header} className={c.align === "right" ? "text-right" : undefined}>
                          {c.header}
                        </Th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.slice(0, SHOW_ROWS).map((r, i) => (
                      <tr key={i}>
                        {r.map((v, j) => (
                          <Td key={j} className={table.columns[j]?.align === "right" ? "text-right tabular-nums" : "whitespace-nowrap"}>
                            {v}
                          </Td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </Table>
                {table.rows.length > SHOW_ROWS && (
                  <p className="text-ink-muted mt-2 text-sm">
                    Se muestran {SHOW_ROWS} de {table.rows.length} filas; exporta para ver todo.
                  </p>
                )}
              </>
            )
          )}
        </>
      )}
    </>
  );
}

export default function ReportesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<Spinner label="Generando reporte" />}>
      {searchParams.then((sp) => (
        <Reports sp={sp} />
      ))}
    </Suspense>
  );
}
