import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CollaboratorHeader } from "@/components/layout/CollaboratorHeader";
import { Alert, Button, Card, Spinner } from "@/components/ui";
import { requireCollaboratorArea } from "@/lib/auth/guards";
import { logoutAction } from "@/lib/auth/actions";
import { todayKey } from "@/lib/ops/time";
import { daysLabel } from "@/lib/validation/ops";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { METHOD_LABELS } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Mi perfil" };

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  supervisor: "Supervisor",
  collaborator: "Colaborador",
};

const hhmm = (t: string) => t.slice(0, 5);

async function ProfileCard() {
  const ctx = await requireCollaboratorArea();
  const supabase = await createSupabaseServerClient();
  const today = todayKey(ctx.company.timezone);

  // RLS: el colaborador solo lee su propia ficha, su asignación de horario y los datos de su empresa.
  // Consultas separadas (sin relaciones embebidas) para no depender de las llaves compuestas.
  const [{ data: emp, error }, { data: assignments }] = await Promise.all([
    supabase
      .from("employees")
      .select("employee_code, full_name, email, branch_id")
      .eq("id", ctx.employee!.id)
      .maybeSingle(),
    supabase
      .from("employee_schedules")
      .select("schedule_id")
      .eq("employee_id", ctx.employee!.id)
      .lte("effective_from", today)
      .or(`effective_to.is.null,effective_to.gte.${today}`)
      .order("effective_from", { ascending: false })
      .limit(1),
  ]);

  if (error || !emp) {
    return (
      <div className="p-4">
        <Alert tone="danger" title="No pudimos cargar tu perfil">
          Intenta de nuevo en un momento.
        </Alert>
      </div>
    );
  }

  const scheduleId = assignments?.[0]?.schedule_id;
  const [{ data: branch }, { data: company }, { data: schedule }] = await Promise.all([
    supabase.from("branches").select("name, registration_method").eq("id", emp.branch_id).maybeSingle(),
    supabase.from("companies").select("registration_method").eq("id", ctx.company.id).maybeSingle(),
    scheduleId
      ? supabase
          .from("schedules")
          .select("start_time, end_time, days_of_week, tolerance_minutes, active")
          .eq("id", scheduleId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const methodKey = branch?.registration_method ?? company?.registration_method;
  const method = methodKey ? METHOD_LABELS[methodKey as keyof typeof METHOD_LABELS] : null;
  const roles = ctx.roles.map((r) => ROLE_LABELS[r.role] ?? r.role);

  const rows: Array<[string, string]> = [
    ["Nombre", emp.full_name],
    ["Número de empleado", emp.employee_code],
    ["Correo", emp.email ?? ctx.email ?? "—"],
    ["Empresa", ctx.company.name],
    ["Sucursal", branch?.name ?? "—"],
    ["Método de registro", method ?? "—"],
    [
      "Horario",
      schedule && schedule.active
        ? `${daysLabel(schedule.days_of_week)}, ${hhmm(schedule.start_time)} – ${hhmm(schedule.end_time)} (tolerancia ${schedule.tolerance_minutes} min)`
        : "Sin horario asignado",
    ],
    ["Rol", roles.length > 0 ? roles.join(", ") : "Colaborador"],
  ];

  return (
    <Card>
      <dl className="flex flex-col gap-3 text-sm">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-ink-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export default function PerfilPage() {
  return (
    <>
      <CollaboratorHeader title="Mi perfil" />
      <div className="-mt-4 flex flex-col gap-4 px-4">
        <Suspense fallback={<Spinner label="Cargando tu perfil" />}>
          <ProfileCard />
        </Suspense>
        <form action={logoutAction}>
          <Button type="submit" variant="outline" icon={<LogOut aria-hidden="true" className="size-5" />}>
            Cerrar sesión
          </Button>
        </form>
      </div>
    </>
  );
}
