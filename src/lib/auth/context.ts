import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export type AppRole = Database["public"]["Enums"]["app_role"];
type RecordStatus = Database["public"]["Enums"]["record_status"];

export type SessionContext = {
  userId: string;
  email: string | null;
  fullName: string | null;
  profileStatus: RecordStatus;
  company: {
    id: string;
    name: string;
    legalName: string | null;
    timezone: string;
    status: RecordStatus;
  } | null;
  roles: Array<{ role: AppRole; branchId: string | null }>;
  isAdmin: boolean;
  isSupervisor: boolean;
  /** Admin o supervisor: puede entrar al panel. */
  canManage: boolean;
  /** "all" = toda la empresa; lista = solo esas sucursales; null = sin alcance de supervisión. */
  branchScope: "all" | string[] | null;
  /** Colaborador activo vinculado a la cuenta (para "Ir a mi checador"). */
  employee: { id: string; branchId: string; fullName: string } | null;
};

/**
 * Tres consultas en paralelo (perfil+empresa, roles propios, colaborador propio).
 * Se filtra por user_id explícitamente: RLS deja a un admin ver los roles y colaboradores
 * de toda su empresa, y aquí solo interesan los del usuario actual.
 * RLS sigue siendo la protección real; esto solo arma el contexto de la interfaz.
 */
export const PROFILE_SELECT =
  "id, full_name, status, company:companies(id, name, legal_name, timezone_default, status)" as const;

type ProfileRow = {
  id: string;
  full_name: string | null;
  status: RecordStatus;
  company: {
    id: string;
    name: string;
    legal_name: string | null;
    timezone_default: string;
    status: RecordStatus;
  } | null;
  user_roles: Array<{ role: AppRole; branch_id: string | null }>;
  employees: Array<{ id: string; branch_id: string; full_name: string; status: RecordStatus }>;
};

/** Convierte la fila de la consulta en el contexto de sesión. Función pura (probada en unitarias). */
export function buildSessionContext(
  user: { id: string; email?: string | null },
  row: ProfileRow,
): SessionContext {
  const company = row.company;
  // Solo cuentan los roles de la empresa actual (las FK compuestas ya lo garantizan; doble chequeo).
  const roles = company ? row.user_roles.map((r) => ({ role: r.role, branchId: r.branch_id })) : [];
  const isAdmin = roles.some((r) => r.role === "admin");
  const supervisorRoles = roles.filter((r) => r.role === "supervisor");
  const isSupervisor = supervisorRoles.length > 0;

  let branchScope: SessionContext["branchScope"] = null;
  if (isAdmin || supervisorRoles.some((r) => r.branchId === null)) {
    branchScope = "all";
  } else if (isSupervisor) {
    branchScope = supervisorRoles.map((r) => r.branchId).filter((b): b is string => b !== null);
  }

  const activeEmployee = row.employees.find((e) => e.status === "active") ?? null;

  return {
    userId: user.id,
    email: user.email ?? null,
    fullName: row.full_name,
    profileStatus: row.status,
    company: company
      ? {
          id: company.id,
          name: company.name,
          legalName: company.legal_name,
          timezone: company.timezone_default,
          status: company.status,
        }
      : null,
    roles,
    isAdmin,
    isSupervisor,
    canManage: isAdmin || isSupervisor,
    branchScope,
    employee: activeEmployee
      ? {
          id: activeEmployee.id,
          branchId: activeEmployee.branch_id,
          fullName: activeEmployee.full_name,
        }
      : null,
  };
}

/**
 * Lee la sesión y arma el contexto. Recibe el cliente para poder probarlo con un
 * cliente simulado (solo en pruebas). Devuelve null si no hay sesión válida.
 */
export async function loadSessionContext(
  supabase: SupabaseClient<Database>,
): Promise<SessionContext | null> {
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (claimsError || !claims?.sub) return null;

  const uid = claims.sub;

  const [profileRes, rolesRes, employeesRes] = await Promise.all([
    supabase.from("profiles").select(PROFILE_SELECT).eq("id", uid).maybeSingle(),
    supabase.from("user_roles").select("role, branch_id").eq("user_id", uid),
    supabase.from("employees").select("id, branch_id, full_name, status").eq("user_id", uid),
  ]);

  const firstError = profileRes.error ?? rolesRes.error ?? employeesRes.error;
  if (firstError) {
    throw new Error(`No se pudo leer la sesión: ${firstError.message}`);
  }
  if (!profileRes.data) return null;

  const profile = profileRes.data as unknown as Omit<ProfileRow, "user_roles" | "employees">;
  return buildSessionContext(
    { id: uid, email: typeof claims.email === "string" ? claims.email : null },
    { ...profile, user_roles: rolesRes.data ?? [], employees: employeesRes.data ?? [] },
  );
}

/** A dónde mandar a cada usuario después de iniciar sesión. */
export function destinationFor(ctx: SessionContext | null): string {
  if (!ctx) return "/login";
  if (ctx.profileStatus !== "active") return "/auth/desactivada";
  if (!ctx.company) return "/onboarding";
  if (ctx.canManage) return "/panel";
  return "/inicio";
}

/** Solo permite rutas internas (evita redirecciones abiertas a otros dominios). */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  // El navegador ignora tabuladores y saltos de línea dentro de una URL: "/\t/sitio.com" acabaría en otro dominio.
  if (!next || !next.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(next) || next.startsWith("//")) {
    return fallback;
  }
  if (next.startsWith("/auth/") || next === "/login") return fallback;
  return next;
}
