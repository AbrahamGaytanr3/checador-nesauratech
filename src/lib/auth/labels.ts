import type { SessionContext } from "./context";

export function roleLabel(
  ctx: Pick<SessionContext, "isAdmin" | "isSupervisor" | "branchScope">,
): string {
  if (ctx.isAdmin) return "Administrador";
  if (ctx.isSupervisor) {
    return ctx.branchScope === "all" ? "Supervisor (toda la empresa)" : "Supervisor de sucursal";
  }
  return "Colaborador";
}
