import { Search, Upload, UserPlus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  Input,
  Label,
  Select,
  Spinner,
  Table,
  Td,
  Th,
  type Tone,
} from "@/components/ui";
import { SelfRegisterCard } from "@/components/team/SelfRegisterCard";
import { requireManager } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ACCOUNT_STATUS_LABELS,
  inScope,
  sanitizeSearch,
  staffHref,
  type AccountStatus,
} from "@/lib/team/staff";
import { ROLE_LABELS, STAFF_PAGE_SIZE, staffFiltersSchema } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Personal" };

type SearchParams = Record<string, string | string[] | undefined>;

const accountTone: Record<AccountStatus, Tone> = {
  no_account: "neutral",
  invited: "warning",
  active: "success",
  inactive: "neutral",
};

async function Staff({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireManager();
  const filters = staffFiltersSchema.parse({
    q: typeof searchParams.q === "string" ? searchParams.q : "",
    sucursal: searchParams.sucursal,
    estado: searchParams.estado,
    pagina: searchParams.pagina,
  });
  const supabase = await createSupabaseServerClient();
  const from = (filters.pagina - 1) * STAFF_PAGE_SIZE;

  // RLS limita a la empresa (y a la sucursal, para supervisores de sucursal).
  let query = supabase
    .from("employees")
    .select("id, employee_code, full_name, email, branch_id, status, user_id", { count: "exact" })
    .order("full_name")
    .range(from, from + STAFF_PAGE_SIZE - 1);
  if (filters.estado === "activos") query = query.eq("status", "active");
  if (filters.estado === "baja") query = query.eq("status", "inactive");
  if (filters.sucursal) query = query.eq("branch_id", filters.sucursal);
  const q = sanitizeSearch(filters.q);
  if (q) query = query.or(`full_name.ilike.*${q}*,employee_code.ilike.*${q}*,email.ilike.*${q}*`);

  const [employeesRes, branchesRes, statusRes] = await Promise.all([
    query,
    supabase.from("branches").select("id, name").order("name"),
    supabase.rpc("fn_team_account_status"),
  ]);
  if (employeesRes.error) {
    throw new Error(`No se pudo cargar el personal: ${employeesRes.error.message}`);
  }
  const employees = employeesRes.data ?? [];
  const total = employeesRes.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / STAFF_PAGE_SIZE));
  const branches = inScope(branchesRes.data ?? [], ctx.branchScope);
  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  const accountStatus = new Map(
    (statusRes.data ?? []).map((s) => [s.employee_id, s.account_status as AccountStatus]),
  );

  const userIds = employees.map((e) => e.user_id).filter((id): id is string => !!id);
  const rolesRes = userIds.length
    ? await supabase.from("user_roles").select("user_id, role").in("user_id", userIds)
    : { data: [] as Array<{ user_id: string; role: keyof typeof ROLE_LABELS }> };
  const rank = { admin: 0, supervisor: 1, collaborator: 2 } as const;
  const roleOf = new Map<string, keyof typeof ROLE_LABELS>();
  for (const r of rolesRes.data ?? []) {
    const prev = roleOf.get(r.user_id);
    if (!prev || rank[r.role] < rank[prev]) roleOf.set(r.user_id, r.role);
  }

  return (
    <>
      <PageHeader
        title="Personal"
        description={`${total} ${total === 1 ? "colaborador" : "colaboradores"} con estos filtros.`}
        actions={
          ctx.isAdmin && (
            <>
              <ButtonLink href="/personal/importar" variant="outline">
                <Upload aria-hidden="true" className="size-5" />
                Importar lista
              </ButtonLink>
              <ButtonLink href="/personal/nuevo">
                <UserPlus aria-hidden="true" className="size-5" />
                Agregar colaborador
              </ButtonLink>
            </>
          )
        }
      />
      {ctx.employee === null && <SelfRegisterCard branches={branches} />}
      <form
        method="get"
        action="/personal"
        role="search"
        className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
      >
        <div>
          <Label htmlFor="q">Buscar</Label>
          <Input id="q" name="q" type="search" placeholder="Nombre, número o correo" defaultValue={filters.q} />
        </div>
        <div>
          <Label htmlFor="sucursal">Sucursal</Label>
          <Select id="sucursal" name="sucursal" defaultValue={filters.sucursal ?? ""}>
            <option value="">Todas</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="estado">Estado</Label>
          <Select id="estado" name="estado" defaultValue={filters.estado}>
            <option value="activos">Activos</option>
            <option value="baja">Dados de baja</option>
            <option value="todos">Todos</option>
          </Select>
        </div>
        <Button type="submit" variant="outline" icon={<Search aria-hidden="true" className="size-5" />}>
          Filtrar
        </Button>
      </form>

      {employees.length === 0 ? (
        <EmptyState
          icon={<Users aria-hidden="true" className="size-6" />}
          title="No hay colaboradores con estos filtros"
          description={ctx.isAdmin ? "Cambia los filtros o agrega a un colaborador." : "Cambia los filtros."}
        />
      ) : (
        <Table caption="Colaboradores">
          <thead>
            <tr>
              <Th>Número</Th>
              <Th>Nombre</Th>
              <Th>Sucursal</Th>
              <Th>Rol</Th>
              <Th>Cuenta</Th>
              <Th>Estado</Th>
            </tr>
          </thead>
          <tbody>
            {employees.map((e) => {
              const account = accountStatus.get(e.id) ?? (e.user_id ? "active" : "no_account");
              const role = e.user_id ? roleOf.get(e.user_id) : undefined;
              return (
                <tr key={e.id}>
                  <Td className="tabular-nums">{e.employee_code}</Td>
                  <Td className="font-medium">
                    <Link href={`/personal/${e.id}`} className="text-primary hover:underline">
                      {e.full_name}
                    </Link>
                    <span className="text-ink-muted block text-xs font-normal">{e.email ?? "Sin correo"}</span>
                  </Td>
                  <Td>{branchName.get(e.branch_id) ?? "—"}</Td>
                  <Td>{role ? ROLE_LABELS[role] : "—"}</Td>
                  <Td>
                    <Badge tone={accountTone[account]}>{ACCOUNT_STATUS_LABELS[account]}</Badge>
                  </Td>
                  <Td>
                    <Badge tone={e.status === "active" ? "success" : "neutral"}>
                      {e.status === "active" ? "Activo" : "Dado de baja"}
                    </Badge>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}

      {pages > 1 && (
        <nav aria-label="Paginación" className="mt-4 flex items-center justify-between gap-2 text-sm">
          {filters.pagina > 1 ? (
            <Link className="text-primary min-h-11 content-center font-semibold" href={staffHref(filters, filters.pagina - 1)}>
              ← Anterior
            </Link>
          ) : (
            <span />
          )}
          <span className="text-ink-muted">
            Página {filters.pagina} de {pages}
          </span>
          {filters.pagina < pages ? (
            <Link className="text-primary min-h-11 content-center font-semibold" href={staffHref(filters, filters.pagina + 1)}>
              Siguiente →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}

export default function PersonalPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<Spinner label="Cargando personal" />}>
      {searchParams.then((sp) => (
        <Staff searchParams={sp} />
      ))}
    </Suspense>
  );
}
