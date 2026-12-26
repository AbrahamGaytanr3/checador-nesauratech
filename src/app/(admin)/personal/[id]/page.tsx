import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageHeader } from "@/components/layout/PageHeader";
import { InviteForm, RoleForm } from "@/components/team/AccessCard";
import { EmployeeOpsSections } from "./EmployeeOpsSections";
import { EmployeeForm } from "@/components/team/EmployeeForm";
import { EmployeeReadOnlyCard } from "@/components/team/EmployeeReadOnlyCard";
import { StatusToggle } from "@/components/team/StatusToggle";
import { Alert, Badge, Card, CardDescription, CardTitle, Spinner } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { setEmployeeStatusAction } from "@/lib/team/actions";
import { ACCOUNT_STATUS_LABELS, type AccountStatus } from "@/lib/team/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ROLE_LABELS } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Colaborador" };

function avisoMessage(aviso?: string): { tone: "success" | "warning"; text: string } | null {
  if (!aviso) return null;
  if (aviso === "creado") return { tone: "success", text: "Colaborador dado de alta." };
  if (aviso === "invitado") {
    return { tone: "success", text: "Colaborador dado de alta e invitación enviada por correo." };
  }
  if (aviso.startsWith("invitacion-fallida")) {
    return {
      tone: "warning",
      text: "El colaborador quedó dado de alta, pero no se pudo enviar la invitación. Intenta de nuevo desde “Acceso”.",
    };
  }
  return null;
}

async function EmployeeDetail({ id, aviso }: { id: string; aviso?: string }) {
  const ctx = await requireManager();
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createSupabaseServerClient();
  const [employeeRes, branchesRes, statusRes] = await Promise.all([
    supabase
      .from("employees")
      .select("id, employee_code, full_name, email, branch_id, status, user_id, job_title, work_mode, remote_days")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("branches").select("id, name, status, timezone").order("name"),
    supabase.rpc("fn_team_account_status"),
  ]);
  const employee = employeeRes.data;
  // RLS: fuera de tu empresa o alcance, no existe para ti.
  if (!employee) notFound();
  // La CURP solo se lee con la función (columna sin permiso de lectura directa). El servidor decide quién la ve:
  // administrador, quien supervisa a esta persona y la propia persona.
  const curpRes = await supabase.rpc("fn_employee_curp", { p_employee_id: id });
  // Con error no se muestra el formulario con la CURP vacía: al guardar se borraría la que ya existe.
  if (curpRes.error) throw new Error("No se pudo leer la CURP del colaborador.");
  const curp = curpRes.data ?? "";

  const account: AccountStatus =
    ((statusRes.data ?? []).find((s) => s.employee_id === id)?.account_status as AccountStatus | undefined) ??
    (employee.user_id ? "active" : "no_account");
  const rolesRes = employee.user_id
    ? await supabase.from("user_roles").select("role, branch_id").eq("user_id", employee.user_id)
    : { data: [] as Array<{ role: keyof typeof ROLE_LABELS; branch_id: string | null }> };
  const rank = { admin: 0, supervisor: 1, collaborator: 2 } as const;
  const roleRow = [...(rolesRes.data ?? [])].sort((a, b) => rank[a.role] - rank[b.role])[0];

  const allBranches = branchesRes.data ?? [];
  const branchOptions = allBranches
    .filter((b) => b.status === "active" || b.id === employee.branch_id)
    .map((b) => ({ id: b.id, name: b.name }));
  const activeBranches = allBranches.filter((b) => b.status === "active").map((b) => ({ id: b.id, name: b.name }));
  const employeeBranch = allBranches.find((b) => b.id === employee.branch_id);
  const branchName = employeeBranch?.name ?? "—";
  const timezone = employeeBranch?.timezone ?? ctx.company.timezone;
  const canCorrect =
    ctx.branchScope === "all" || (Array.isArray(ctx.branchScope) && ctx.branchScope.includes(employee.branch_id));
  const active = employee.status === "active";
  const notice = avisoMessage(aviso);

  return (
    <>
      <PageHeader
        title={employee.full_name}
        description={`Número ${employee.employee_code} · ${branchName}`}
      />
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        {!active && <Alert tone="warning">Dado de baja: no puede registrar asistencia. Su historial se conserva.</Alert>}

        {ctx.isAdmin ? (
          <EmployeeForm
            branches={branchOptions}
            emailLocked={!!employee.user_id}
            employee={{
              id: employee.id,
              employeeCode: employee.employee_code,
              fullName: employee.full_name,
              email: employee.email ?? "",
              branchId: employee.branch_id,
              curp,
              jobTitle: employee.job_title ?? "",
              workMode: employee.work_mode as "onsite" | "hybrid" | "remote",
              remoteDays: employee.remote_days ?? [],
            }}
          />
        ) : (
          <EmployeeReadOnlyCard
            employeeCode={employee.employee_code}
            fullName={employee.full_name}
            email={employee.email}
            branchName={branchName}
            role={roleRow ? ROLE_LABELS[roleRow.role] : null}
            active={active}
            account={ACCOUNT_STATUS_LABELS[account]}
            curp={curp}
            jobTitle={employee.job_title}
            workMode={employee.work_mode}
            remoteDays={employee.remote_days ?? []}
          />
        )}

        {ctx.isAdmin && (
          <Card className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>Acceso</CardTitle>
                <CardDescription>Cuenta para entrar al checador.</CardDescription>
              </div>
              <Badge tone={account === "active" ? "success" : account === "invited" ? "warning" : "neutral"}>
                {ACCOUNT_STATUS_LABELS[account]}
              </Badge>
            </div>
            {!active ? (
              <p className="text-ink-muted text-sm">Reactiva al colaborador para gestionar su acceso.</p>
            ) : account === "no_account" ? (
              employee.email ? (
                <InviteForm employeeId={employee.id} branches={activeBranches} resend={false} />
              ) : (
                <p className="text-ink-muted text-sm">Agrega su correo para poder invitarlo.</p>
              )
            ) : account === "invited" ? (
              <>
                <p className="text-sm">
                  Invitación enviada a <strong className="break-all">{employee.email}</strong>. Aún no crea su contraseña.
                </p>
                <InviteForm employeeId={employee.id} branches={activeBranches} resend />
              </>
            ) : account === "active" ? (
              <RoleForm
                employeeId={employee.id}
                branches={activeBranches}
                role={roleRow?.role ?? "collaborator"}
                scopeBranchId={roleRow?.branch_id ?? ""}
              />
            ) : (
              <p className="text-ink-muted text-sm">La cuenta de esta persona está desactivada.</p>
            )}
          </Card>
        )}

        {ctx.isAdmin && (
          <Card className="flex flex-col gap-4">
            <div>
              <CardTitle>{active ? "Dar de baja" : "Reactivar"}</CardTitle>
              <CardDescription>La baja es lógica: no se borra ningún registro de asistencia.</CardDescription>
            </div>
            <StatusToggle
              id={employee.id}
              active={active}
              action={setEmployeeStatusAction}
              deactivateLabel="Dar de baja"
              activateLabel="Reactivar colaborador"
              confirmTitle={`¿Dar de baja a ${employee.full_name}?`}
              confirmDescription="Ya no podrá registrar asistencia. El historial se conserva."
            />
          </Card>
        )}
      </div>
      <div className="mt-6 grid max-w-4xl grid-cols-1 gap-6">
        <EmployeeOpsSections
          employeeId={employee.id}
          employeeName={employee.full_name}
          branchId={employee.branch_id}
          timezone={timezone}
          isAdmin={ctx.isAdmin}
          canCorrect={canCorrect}
        />
      </div>
    </>
  );
}

export default function ColaboradorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<Spinner label="Cargando colaborador" />}>
      {Promise.all([params, searchParams]).then(([{ id }, sp]) => (
        <EmployeeDetail id={id} aviso={typeof sp.aviso === "string" ? sp.aviso : undefined} />
      ))}
    </Suspense>
  );
}
