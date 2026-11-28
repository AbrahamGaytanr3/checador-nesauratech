/**
 * Utilidades puras para /personal (probadas en unitarias).
 */

/** Quita caracteres con significado en los filtros de PostgREST (`,()`), comodines y barras. */
export function sanitizeSearch(q: string): string {
  return q.replace(/[,()%*\\:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

export type AccountStatus = "no_account" | "inactive" | "invited" | "active";

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  no_account: "Sin invitar",
  invited: "Invitado",
  active: "Activo",
  inactive: "Desactivado",
};

/** Construye la URL de /personal conservando filtros (para paginación). */
export function staffHref(
  filters: { q: string; sucursal?: string; estado: string },
  pagina: number,
): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.sucursal) params.set("sucursal", filters.sucursal);
  if (filters.estado !== "activos") params.set("estado", filters.estado);
  if (pagina > 1) params.set("pagina", String(pagina));
  const qs = params.toString();
  return qs ? `/personal?${qs}` : "/personal";
}

/** Sucursales dentro del alcance del usuario (presentación; la seguridad la pone RLS). */
export function inScope<T extends { id: string }>(branches: T[], scope: "all" | string[] | null): T[] {
  if (scope === "all") return branches;
  if (!scope) return [];
  return branches.filter((b) => scope.includes(b.id));
}
