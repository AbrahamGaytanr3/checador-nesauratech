import { ScrollText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, Button, EmptyState, Input, Label, Select, Spinner, Table, Td, Th } from "@/components/ui";
import { addDays, formatTime, localDateKey, startOfLocalDay } from "@/lib/attendance/format";
import { requireAdmin } from "@/lib/auth/guards";
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS, auditChanges } from "@/lib/ops/audit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AUDIT_ENTITIES, auditFiltersSchema } from "@/lib/validation/ops";

export const metadata: Metadata = { title: "Auditoría" };

const PAGE_SIZE = 50;
type SearchParams = Record<string, string | string[] | undefined>;

function employeeIdOf(data: unknown): string | null {
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const v = (data as Record<string, unknown>).employee_id;
    return typeof v === "string" ? v : null;
  }
  return null;
}

async function AuditList({ sp }: { sp: SearchParams }) {
  // Solo administradores: lo exige la página y también RLS (audit_select).
  const ctx = await requireAdmin();
  const f = auditFiltersSchema.parse(sp);
  const page = f.pagina ?? 1;
  const tz = ctx.company.timezone;
  const supabase = await createSupabaseServerClient();

  let q = supabase
    .from("audit_logs")
    .select("id, entity, entity_id, action, actor_user_id, before_data, after_data, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (f.entidad) q = q.eq("entity", f.entidad);
  if (f.desde) q = q.gte("created_at", startOfLocalDay(f.desde, tz).toISOString());
  if (f.hasta) q = q.lt("created_at", startOfLocalDay(addDays(f.hasta, 1), tz).toISOString());
  const { data, count, error } = await q;
  if (error) throw new Error(`No se pudo cargar la auditoría: ${error.message}`);
  const logs = data ?? [];

  const actorIds = [...new Set(logs.map((l) => l.actor_user_id).filter((x): x is string => !!x))];
  const empIds = [
    ...new Set(logs.flatMap((l) => [employeeIdOf(l.after_data), employeeIdOf(l.before_data)]).filter((x): x is string => !!x)),
  ];
  const [actorsRes, empsRes] = await Promise.all([
    actorIds.length
      ? supabase.from("profiles").select("id, full_name").in("id", actorIds)
      : Promise.resolve({ data: [] as Array<{ id: string; full_name: string | null }> }),
    empIds.length
      ? supabase.from("employees").select("id, full_name").in("id", empIds)
      : Promise.resolve({ data: [] as Array<{ id: string; full_name: string }> }),
  ]);
  const actorName = new Map((actorsRes.data ?? []).map((a) => [a.id, a.full_name ?? "Usuario"]));
  const empName = new Map((empsRes.data ?? []).map((e) => [e.id, e.full_name]));
  const total = count ?? logs.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    if (f.entidad) params.set("entidad", f.entidad);
    if (f.desde) params.set("desde", f.desde);
    if (f.hasta) params.set("hasta", f.hasta);
    params.set("pagina", String(p));
    return `/auditoria?${params.toString()}`;
  };

  return (
    <>
      <PageHeader title="Auditoría" description="Quién cambió qué y cuándo. Los registros no se pueden editar ni borrar." />
      <form method="get" className="mb-6 grid grid-cols-2 items-end gap-3 md:grid-cols-4">
        <div>
          <Label htmlFor="a-entidad">Sección</Label>
          <Select id="a-entidad" name="entidad" defaultValue={f.entidad ?? ""}>
            <option value="">Todas</option>
            {AUDIT_ENTITIES.map((e) => (
              <option key={e} value={e}>
                {AUDIT_ENTITY_LABELS[e] ?? e}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="a-desde">Desde</Label>
          <Input id="a-desde" type="date" name="desde" defaultValue={f.desde ?? ""} />
        </div>
        <div>
          <Label htmlFor="a-hasta">Hasta</Label>
          <Input id="a-hasta" type="date" name="hasta" defaultValue={f.hasta ?? ""} />
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
          <Link href="/auditoria" className="text-primary min-h-11 content-center text-sm font-medium hover:underline">
            Limpiar
          </Link>
        </div>
      </form>

      {logs.length === 0 ? (
        <EmptyState
          icon={<ScrollText aria-hidden="true" className="size-6" />}
          title="Sin movimientos"
          description="No hay registros de auditoría con estos filtros."
        />
      ) : (
        <>
          <Table caption="Registro de auditoría">
            <thead>
              <tr>
                <Th>Fecha</Th>
                <Th>Quién</Th>
                <Th>Sección</Th>
                <Th>Acción</Th>
                <Th>Cambios (antes → después)</Th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => {
                const changes = auditChanges(l.before_data, l.after_data);
                const emp = employeeIdOf(l.after_data) ?? employeeIdOf(l.before_data);
                return (
                  <tr key={l.id} className="align-top">
                    <Td className="tabular-nums whitespace-nowrap">
                      {localDateKey(l.created_at, tz)}
                      <p className="text-ink-muted text-xs">{formatTime(l.created_at, tz)}</p>
                    </Td>
                    <Td>{l.actor_user_id ? (actorName.get(l.actor_user_id) ?? "Usuario") : "Sistema"}</Td>
                    <Td>
                      {AUDIT_ENTITY_LABELS[l.entity] ?? l.entity}
                      {emp && empName.get(emp) && <p className="text-ink-muted text-xs">{empName.get(emp)}</p>}
                    </Td>
                    <Td>
                      <Badge tone={l.action === "manual_insert" ? "info" : l.action === "delete" ? "danger" : "neutral"}>
                        {AUDIT_ACTION_LABELS[l.action] ?? l.action}
                      </Badge>
                    </Td>
                    <Td>
                      {changes.length === 0 ? (
                        <span className="text-ink-muted">Sin cambios visibles</span>
                      ) : (
                        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                          {changes.map((c) => (
                            <div key={c.field} className="contents">
                              <dt className="text-ink-muted">{c.label}</dt>
                              <dd className="break-words">
                                {l.action !== "insert" && l.action !== "manual_insert" && (
                                  <>
                                    <span className="line-through">{c.before}</span>
                                    <span aria-hidden="true"> → </span>
                                    <span className="sr-only"> cambió a </span>
                                  </>
                                )}
                                <span className="font-medium">{c.after}</span>
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <nav aria-label="Páginas" className="mt-4 flex items-center justify-between gap-2 text-sm">
            <p className="text-ink-muted">
              Página {page} de {pages} · {total} movimientos
            </p>
            <div className="flex gap-2">
              {page > 1 && (
                <Link href={pageHref(page - 1)} className="text-primary font-medium hover:underline">
                  Anterior
                </Link>
              )}
              {page < pages && (
                <Link href={pageHref(page + 1)} className="text-primary font-medium hover:underline">
                  Siguiente
                </Link>
              )}
            </div>
          </nav>
        </>
      )}
    </>
  );
}

export default function AuditoriaPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<Spinner label="Cargando auditoría" />}>
      {searchParams.then((sp) => (
        <AuditList sp={sp} />
      ))}
    </Suspense>
  );
}
