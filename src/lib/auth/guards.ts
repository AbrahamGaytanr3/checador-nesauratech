import "server-only";

import { redirect } from "next/navigation";
import type { SessionContext } from "./context";
import { getSessionContext } from "./session";

type CompanyContext = SessionContext & { company: NonNullable<SessionContext["company"]> };

/** Hay sesión y la cuenta está activa. Si no, a /login (o a cerrar sesión si está desactivada). */
export async function requireSession(): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (ctx.profileStatus !== "active") redirect("/auth/desactivada");
  return ctx;
}

/** Además, la cuenta pertenece a una empresa activa. Sin empresa → /onboarding. */
export async function requireCompany(): Promise<CompanyContext> {
  const ctx = await requireSession();
  if (!ctx.company) redirect("/onboarding");
  if (ctx.company.status !== "active") redirect("/auth/desactivada");
  return ctx as CompanyContext;
}

/** Panel administrativo: admin o supervisor. Un colaborador va a su checador. */
export async function requireManager(): Promise<CompanyContext> {
  const ctx = await requireCompany();
  if (!ctx.canManage) redirect("/inicio");
  return ctx;
}

/** Solo administradores (configuración de empresa). */
export async function requireAdmin(): Promise<CompanyContext> {
  const ctx = await requireCompany();
  if (!ctx.isAdmin) redirect(ctx.canManage ? "/panel" : "/inicio");
  return ctx;
}

/** Área del colaborador: necesita un registro de colaborador activo vinculado. */
export async function requireCollaboratorArea(): Promise<CompanyContext> {
  const ctx = await requireCompany();
  if (!ctx.employee) redirect(ctx.canManage ? "/panel" : "/sin-acceso");
  return ctx;
}
