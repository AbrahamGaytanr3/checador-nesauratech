import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { handleInvitation, type InvitationDeps } from "@/lib/team/invitations";

/**
 * Pruebas de integración del handler de invitaciones con clientes de Supabase SIMULADOS
 * (solo aquí). Las reglas reales de la BD se prueban en supabase/tests/04_team_management_tests.sql.
 */
const COMPANY_A = "11111111-1111-4111-8111-111111111111";
const EMP = "22222222-2222-4222-8222-222222222222";
const BRANCH_A = "33333333-3333-4333-8333-333333333333";
const NEW_USER = "44444444-4444-4444-8444-444444444444";

type Filters = Record<string, unknown>;
type TableHandler = (
  filters: Filters,
  opts: { count?: boolean },
) => { data?: unknown; count?: number };

function fakeClient(cfg: {
  uid?: string | null;
  tables?: Record<string, TableHandler>;
  rpc?: Record<string, (args: Record<string, unknown>) => { data?: unknown; error?: unknown }>;
  invite?: () => { data: unknown; error: unknown };
}) {
  const calls: Array<[string, unknown]> = [];
  const from = (table: string) => {
    const filters: Filters = {};
    let count = false;
    const run = () => {
      const r = cfg.tables?.[table]?.(filters, { count }) ?? { data: null };
      return { data: r.data ?? null, count: r.count ?? null, error: null };
    };
    const q = {
      select: (_cols: string, opts?: { count?: string }) => {
        if (opts?.count) count = true;
        return q;
      },
      eq: (col: string, val: unknown) => {
        filters[col] = val;
        return q;
      },
      not: (col: string) => {
        filters[`not:${col}`] = true;
        return q;
      },
      maybeSingle: async () => run(),
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(run()).then(resolve),
    };
    return q;
  };
  const client = {
    auth: {
      getClaims: async () =>
        cfg.uid ? { data: { claims: { sub: cfg.uid } }, error: null } : { data: null, error: null },
      admin: {
        inviteUserByEmail: vi.fn(async (email: string, opts: unknown) => {
          calls.push(["invite", { email, opts }]);
          return cfg.invite?.() ?? { data: { user: { id: NEW_USER } }, error: null };
        }),
        deleteUser: vi.fn(async (id: string) => {
          calls.push(["deleteUser", id]);
          return { error: null };
        }),
      },
    },
    from,
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push(["rpc:" + name, args]);
      const r = cfg.rpc?.[name]?.(args) ?? { data: null, error: null };
      return { data: r.data ?? null, error: r.error ?? null };
    },
  };
  return { client: client as unknown as SupabaseClient<Database>, calls };
}

const employeeRow = (over: Partial<Record<string, unknown>> = {}) => ({
  id: EMP,
  company_id: COMPANY_A,
  email: "ana@ejemplo.mx",
  full_name: "Ana",
  status: "active",
  user_id: null,
  ...over,
});

function setup(opts: {
  isAdmin?: boolean;
  employee?: ReturnType<typeof employeeRow> | null;
  used?: number;
  max?: number;
  invite?: () => { data: unknown; error: unknown };
  linkError?: { message: string } | null;
  profileCompany?: string | null;
  branchExists?: boolean;
  adminThrows?: boolean;
}) {
  const session = fakeClient({
    uid: "admin-user",
    tables: {
      employees: (f, o) =>
        o.count
          ? { count: opts.used ?? 0 }
          : {
              data:
                f.id === EMP ? (opts.employee === undefined ? employeeRow() : opts.employee) : null,
            },
      subscriptions: () => ({ data: { max_employees: opts.max ?? 10 } }),
      branches: () => ({ data: opts.branchExists === false ? null : { id: BRANCH_A } }),
    },
    rpc: {
      app_is_admin: () => ({ data: opts.isAdmin ?? true }),
      fn_link_invited_user: () => ({ error: opts.linkError ?? null }),
    },
  });
  const admin = fakeClient({
    invite: opts.invite,
    tables: { profiles: () => ({ data: { company_id: opts.profileCompany ?? null } }) },
  });
  const deps: InvitationDeps = {
    session: session.client,
    getAdmin: () => {
      if (opts.adminThrows) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY");
      return admin.client;
    },
    appUrl: "https://app.test",
    log: () => {},
  };
  return { deps, session, admin };
}

const body = { employeeId: EMP, role: "collaborator", scopeBranchId: null };

describe("POST /api/admin/invitations (handleInvitation)", () => {
  it("admin válido: invita y vincula con la sesión del admin", async () => {
    const { deps, session, admin } = setup({});
    const r = await handleInvitation(deps, body);
    expect(r.status).toBe(201);
    expect(r.body.code).toBe("invited");
    const invite = admin.calls.find(([n]) => n === "invite")?.[1] as {
      opts: { redirectTo: string };
    };
    expect(invite.opts.redirectTo).toBe("https://app.test/bienvenida");
    expect(session.calls).toContainEqual([
      "rpc:fn_link_invited_user",
      { p_user_id: NEW_USER, p_employee_id: EMP, p_role: "collaborator" },
    ]);
  });

  it("no admin (supervisor o colaborador): 403 y no envía correo", async () => {
    const { deps, admin } = setup({ isAdmin: false });
    const r = await handleInvitation(deps, body);
    expect(r.status).toBe(403);
    expect(admin.calls).toHaveLength(0);
  });

  it("otra empresa: el colaborador no es visible por RLS → 404 aunque el ID sea válido", async () => {
    const { deps, admin } = setup({ employee: null });
    const r = await handleInvitation(deps, body);
    expect(r.status).toBe(404);
    expect(admin.calls).toHaveLength(0);
  });

  it("alcance a sucursal de otra empresa: 422", async () => {
    const { deps } = setup({ branchExists: false });
    const r = await handleInvitation(deps, {
      ...body,
      role: "supervisor",
      scopeBranchId: BRANCH_A,
    });
    expect(r.status).toBe(422);
  });

  it("límite del plan excedido: 409 sin enviar correo", async () => {
    const { deps, admin } = setup({ used: 10, max: 10 });
    const r = await handleInvitation(deps, body);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe("employee_limit_reached");
    expect(admin.calls).toHaveLength(0);
  });

  it("correo ya registrado (otra empresa): 409", async () => {
    const { deps } = setup({
      invite: () => ({
        data: { user: null },
        error: { status: 422, code: "email_exists", message: "already been registered" },
      }),
    });
    const r = await handleInvitation(deps, body);
    expect(r.status).toBe(409);
    expect(r.body.message).toMatch(/otra cuenta o empresa/);
  });

  it("si la BD rechaza la vinculación, borra la cuenta recién creada", async () => {
    const { deps, admin } = setup({ linkError: { message: "employee_limit_reached" } });
    const r = await handleInvitation(deps, body);
    expect(r.status).toBe(409);
    expect(admin.calls).toContainEqual(["deleteUser", NEW_USER]);
  });

  it("reenvío: colaborador ya vinculado e invitado", async () => {
    const { deps, session } = setup({
      employee: employeeRow({ user_id: NEW_USER }),
    });
    const r = await handleInvitation(deps, body);
    expect(r.status).toBe(200);
    expect(r.body.code).toBe("resent");
    expect(session.calls.some(([n]) => n === "rpc:fn_link_invited_user")).toBe(false);
  });

  it("reenvío a quien ya activó su cuenta: 409", async () => {
    const { deps } = setup({
      employee: employeeRow({ user_id: NEW_USER }),
      invite: () => ({ data: { user: null }, error: { status: 422, code: "email_exists" } }),
    });
    expect((await handleInvitation(deps, body)).body.code).toBe("already_active");
  });

  it("sin clave de servicio configurada: 503", async () => {
    const { deps } = setup({ adminThrows: true });
    expect((await handleInvitation(deps, body)).status).toBe(503);
  });

  it("cuerpo inválido y colaborador sin correo", async () => {
    const { deps } = setup({});
    expect((await handleInvitation(deps, { employeeId: "x" })).status).toBe(400);
    expect(
      (await handleInvitation(deps, { ...body, role: "collaborator", scopeBranchId: BRANCH_A }))
        .status,
    ).toBe(400);
    const noEmail = setup({ employee: employeeRow({ email: null }) });
    expect((await handleInvitation(noEmail.deps, body)).status).toBe(422);
  });
});
