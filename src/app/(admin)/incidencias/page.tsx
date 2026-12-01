import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ResolveIncidentDialog } from "@/components/ops/OpsDialogs";
import { Badge, Button, EmptyState, Input, Label, Select, Spinner, Table, Td, Th } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { inScope } from "@/lib/team/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  INCIDENT_STATUS_LABELS,
  INCIDENT_TYPE_LABELS,
  INCIDENT_TYPES,
  incidentFiltersSchema,
  type IncidentType,
} from "@/lib/validation/ops";

export const metadata: Metadata = { title: "Incidencias" };

const LIMIT = 200;
type SearchParams = Record<string, string | string[] | undefined>;

async function IncidentList({ sp }: { sp: SearchParams }) {
  const ctx = await requireManager();
  const f = incidentFiltersSchema.parse(sp);
  const estado = f.estado ?? "open";
  const supabase = await createSupabaseServerClient();

  const { data: branchRows } = await supabase.from("branches").select("id, name").order("name");
  const branches = inScope(branchRows ?? [], ctx.branchScope);
  const branchName = new Map(branches.map((b) => [b.id, b.name]));

  // RLS ya limita a la empresa y al alcance del supervisor; el filtro de sucursal es de presentación.
  let empQuery = supabase.from("employees").select("id, full_name, branch_id");
  if (f.sucursal) empQuery = empQuery.eq("branch_id", f.sucursal);
  const { data: employees } = await empQuery;
  const empMap = new Map((employees ?? []).map((e) => [e.id, e]));

  let q = supabase
    .from("incidents")
    .select("id, employee_id, type, status, incident_date, detail, resolution_note, resolved_at")
    .order("incident_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (estado !== "todas") q = q.eq("status", estado);
  if (f.tipo) q = q.eq("type", f.tipo);
  if (f.desde) q = q.gte("incident_date", f.desde);
  if (f.hasta) q = q.lte("incident_date", f.hasta);
  if (f.sucursal) q = q.in("employee_id", [...empMap.keys()]);
  const { data, error } = await q;
  if (error) throw new Error(`No se pudieron cargar las incidencias: ${error.message}`);
  const incidents = data ?? [];

  return (
    <>
      <PageHeader title="Incidencias" description="Retardos, registros incompletos y jornadas sin salida." />
      <form method="get" className="mb-6 grid grid-cols-2 items-end gap-3 md:grid-cols-6">
        <div>
          <Label htmlFor="f-estado">Estado</Label>
          <Select id="f-estado" name="estado" defaultValue={estado}>
            <option value="open">Abiertas</option>
            <option value="resolved">Resueltas</option>
            <option value="dismissed">Descartadas</option>
            <option value="todas">Todas</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="f-tipo">Tipo</Label>
          <Select id="f-tipo" name="tipo" defaultValue={f.tipo ?? ""}>
            <option value="">Todos</option>
            {INCIDENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {INCIDENT_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="f-sucursal">Sucursal</Label>
          <Select id="f-sucursal" name="sucursal" defaultValue={f.sucursal ?? ""}>
            <option value="">Todas</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="f-desde">Desde</Label>
          <Input id="f-desde" type="date" name="desde" defaultValue={f.desde ?? ""} />
        </div>
        <div>
          <Label htmlFor="f-hasta">Hasta</Label>
          <Input id="f-hasta" type="date" name="hasta" defaultValue={f.hasta ?? ""} />
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
          <Link href="/incidencias" className="text-primary min-h-11 content-center text-sm font-medium hover:underline">
            Limpiar
          </Link>
        </div>
      </form>

      {incidents.length === 0 ? (
        <EmptyState
          icon={<ClipboardList aria-hidden="true" className="size-6" />}
          title="Sin incidencias"
          description="No hay incidencias con estos filtros."
        />
      ) : (
        <>
          <Table caption="Incidencias">
            <thead>
              <tr>
                <Th>Fecha</Th>
                <Th>Colaborador</Th>
                <Th>Tipo</Th>
                <Th>Detalle</Th>
                <Th>Estado</Th>
                <Th>
                  <span className="sr-only">Acción</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((i) => {
                const e = empMap.get(i.employee_id);
                const type = INCIDENT_TYPE_LABELS[i.type as IncidentType] ?? i.type;
                return (
                  <tr key={i.id}>
                    <Td className="tabular-nums whitespace-nowrap">{i.incident_date}</Td>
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
                    <Td>
                      {i.status === "open" && (
                        <ResolveIncidentDialog
                          incidentId={i.id}
                          summary={`${type} del ${i.incident_date}${e ? ` · ${e.full_name}` : ""}`}
                        />
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          {incidents.length === LIMIT && (
            <p className="text-ink-muted mt-2 text-sm">Se muestran las {LIMIT} más recientes; usa los filtros para acotar.</p>
          )}
        </>
      )}
    </>
  );
}

export default function IncidenciasPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<Spinner label="Cargando incidencias" />}>
      {searchParams.then((sp) => (
        <IncidentList sp={sp} />
      ))}
    </Suspense>
  );
}
