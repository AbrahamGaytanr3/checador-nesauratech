import { describe, expect, it, vi } from "vitest";
import {
  buildSessionContext,
  destinationFor,
  loadSessionContext,
  safeNextPath,
  type SessionContext,
} from "@/lib/auth/context";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

const company = {
  id: "c1",
  name: "Panadería Sol",
  legal_name: null,
  timezone_default: "America/Mexico_City",
  status: "active" as const,
};

function row(overrides: Partial<Parameters<typeof buildSessionContext>[1]> = {}) {
  return {
    id: "u1",
    full_name: "Ana",
    status: "active" as const,
    company,
    user_roles: [],
    employees: [],
    ...overrides,
  };
}

describe("buildSessionContext", () => {
  it("admin: alcance de toda la empresa y puede gestionar", () => {
    const ctx = buildSessionContext(
      { id: "u1" },
      row({ user_roles: [{ role: "admin", branch_id: null }] }),
    );
    expect(ctx.isAdmin).toBe(true);
    expect(ctx.canManage).toBe(true);
    expect(ctx.branchScope).toBe("all");
    expect(ctx.company?.name).toBe("Panadería Sol");
  });

  it("supervisor de sucursal: alcance limitado a sus sucursales", () => {
    const ctx = buildSessionContext(
      { id: "u1" },
      row({
        user_roles: [
          { role: "supervisor", branch_id: "b1" },
          { role: "supervisor", branch_id: "b2" },
        ],
      }),
    );
    expect(ctx.isSupervisor).toBe(true);
    expect(ctx.isAdmin).toBe(false);
    expect(ctx.branchScope).toEqual(["b1", "b2"]);
  });

  it("supervisor sin sucursal: toda la empresa", () => {
    const ctx = buildSessionContext(
      { id: "u1" },
      row({ user_roles: [{ role: "supervisor", branch_id: null }] }),
    );
    expect(ctx.branchScope).toBe("all");
  });

  it("colaborador: sin alcance de supervisión; solo cuenta el colaborador activo", () => {
    const ctx = buildSessionContext(
      { id: "u1" },
      row({
        user_roles: [{ role: "collaborator", branch_id: null }],
        employees: [
          { id: "e0", branch_id: "b1", full_name: "Ana", status: "inactive" },
          { id: "e1", branch_id: "b1", full_name: "Ana", status: "active" },
        ],
      }),
    );
    expect(ctx.canManage).toBe(false);
    expect(ctx.branchScope).toBeNull();
    expect(ctx.employee?.id).toBe("e1");
  });

  it("sin empresa: ignora roles y no hay empresa", () => {
    const ctx = buildSessionContext(
      { id: "u1" },
      row({ company: null, user_roles: [{ role: "admin", branch_id: null }] }),
    );
    expect(ctx.company).toBeNull();
    expect(ctx.isAdmin).toBe(false);
  });
});

describe("destinationFor", () => {
  const base = buildSessionContext({ id: "u1" }, row());
  const withRole = (role: "admin" | "collaborator"): SessionContext =>
    buildSessionContext({ id: "u1" }, row({ user_roles: [{ role, branch_id: null }] }));

  it.each([
    ["sin sesión", null, "/login"],
    ["perfil desactivado", { ...base, profileStatus: "inactive" as const }, "/auth/desactivada"],
    ["sin empresa", { ...base, company: null }, "/onboarding"],
    ["admin", withRole("admin"), "/panel"],
    ["colaborador", withRole("collaborator"), "/inicio"],
  ])("%s → %s", (_n, ctx, expected) => {
    expect(destinationFor(ctx)).toBe(expected);
  });
});

describe("safeNextPath (evita redirecciones abiertas)", () => {
  it.each([
    ["/personal", "/personal"],
    ["/reportes?mes=11", "/reportes?mes=11"],
    ["https://malo.com", "/panel"],
    ["//malo.com", "/panel"],
    ["/\\malo.com", "/panel"],
    ["/auth/desactivada", "/panel"],
    ["/login", "/panel"],
    ["", "/panel"],
    [null, "/panel"],
  ])("%s → %s", (input, expected) => {
    expect(safeNextPath(input, "/panel")).toBe(expected);
  });
});

/** Cliente simulado SOLO para pruebas: imita la forma de las respuestas de supabase-js. */
function fakeClient(opts: {
  sub?: string;
  profile?: ReturnType<typeof row> | null;
  roles?: Array<{ role: string; branch_id: string | null }>;
  employees?: unknown[];
  error?: { message: string };
}) {
  const eqCalls: Array<[string, string, string]> = [];
  const result = (table: string) => {
    if (table === "profiles") {
      const p = opts.profile === undefined ? row() : opts.profile;
      return {
        data: p ? { id: p.id, full_name: p.full_name, status: p.status, company: p.company } : null,
        error: opts.error ?? null,
      };
    }
    if (table === "user_roles") return { data: opts.roles ?? [], error: null };
    return { data: opts.employees ?? [], error: null };
  };
  const client = {
    auth: {
      getClaims: vi.fn(async () =>
        opts.sub
          ? { data: { claims: { sub: opts.sub, email: "ana@ejemplo.mx" } }, error: null }
          : { data: null, error: null },
      ),
    },
    from: (table: string) => ({
      select: () => ({
        eq: (col: string, val: string) => {
          eqCalls.push([table, col, val]);
          const r = result(table);
          return Object.assign(Promise.resolve(r), { maybeSingle: async () => r });
        },
      }),
    }),
  };
  return { client: client as unknown as SupabaseClient<Database>, eqCalls };
}

describe("loadSessionContext", () => {
  it("sin sesión devuelve null sin consultar tablas", async () => {
    const { client, eqCalls } = fakeClient({});
    expect(await loadSessionContext(client)).toBeNull();
    expect(eqCalls).toHaveLength(0);
  });

  it("filtra roles y colaborador por el usuario actual (no por toda la empresa)", async () => {
    const { client, eqCalls } = fakeClient({
      sub: "u1",
      roles: [{ role: "admin", branch_id: null }],
    });
    const ctx = await loadSessionContext(client);
    expect(ctx?.isAdmin).toBe(true);
    expect(ctx?.email).toBe("ana@ejemplo.mx");
    expect(eqCalls).toEqual(
      expect.arrayContaining([
        ["profiles", "id", "u1"],
        ["user_roles", "user_id", "u1"],
        ["employees", "user_id", "u1"],
      ]),
    );
  });

  it("perfil inexistente → null", async () => {
    const { client } = fakeClient({ sub: "u1", profile: null });
    expect(await loadSessionContext(client)).toBeNull();
  });

  it("error de base de datos → lanza", async () => {
    const { client } = fakeClient({ sub: "u1", error: { message: "boom" } });
    await expect(loadSessionContext(client)).rejects.toThrow(/boom/);
  });
});
