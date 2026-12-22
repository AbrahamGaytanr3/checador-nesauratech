import { Clock, Coffee, LogIn, MapPin } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { mapUrl, rangeText } from "@/components/commissions/CommissionBits";
import { CheckInPanel } from "@/components/checador/CheckInPanel";
import { LiveClock } from "@/components/checador/LiveClock";
import { CollaboratorHeader } from "@/components/layout/CollaboratorHeader";
import { Alert, Badge, Card, Spinner, type Tone } from "@/components/ui";
import { eventTypeLabel } from "@/lib/attendance/codes";
import { formatTime, localDateKey } from "@/lib/attendance/format";
import { parseMyAttendanceState, type AttendanceState } from "@/lib/attendance/schemas";
import { requireCollaboratorArea } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { METHOD_LABELS } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Inicio" };

const stateUi: Record<AttendanceState, { label: string; tone: Tone; icon: typeof Clock }> = {
  off: { label: "Sin jornada abierta", tone: "neutral", icon: Clock },
  working: { label: "Trabajando", tone: "success", icon: LogIn },
  on_break: { label: "En descanso", tone: "warning", icon: Coffee },
};

async function Checador() {
  await requireCollaboratorArea();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("fn_my_attendance_state");
  const parsed = parseMyAttendanceState(data);

  if (error || !parsed.success) {
    return (
      <div className="p-4">
        <Alert tone="danger" title="No pudimos cargar tu estado">
          {parsed.success ? "Intenta de nuevo en un momento." : parsed.error}
        </Alert>
      </div>
    );
  }
  if (!parsed.data.ok) {
    return (
      <div className="p-4">
        <Alert tone="warning" title="Sin colaborador activo">
          Tu cuenta no está vinculada a un colaborador activo. Pide a tu administrador que revise tu alta.
        </Alert>
      </div>
    );
  }

  const s = parsed.data;
  const ui = stateUi[s.state];

  // Comisión programada (aún no vigente): la función del servidor solo devuelve la vigente.
  // RLS: el colaborador solo lee sus propias comisiones.
  const today = localDateKey(s.server_now, s.timezone);
  const { data: upcomingRows } = s.commission
    ? { data: null }
    : await supabase
        .from("commissions")
        .select("destination_name, dest_lat, dest_lng, radius_m, starts_on, ends_on")
        .eq("status", "active")
        .gt("starts_on", today)
        .order("starts_on", { ascending: true })
        .limit(1);
  const upcoming = upcomingRows?.[0] ?? null;

  // Modalidad según la ficha propia (RLS: solo lee la suya). Es informativo: el servidor decide cómo se registra.
  const { data: me } = await supabase.from("employees").select("work_mode, remote_days").eq("id", s.employee_id).maybeSingle();
  const isoWeekday = ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) + 1; // 1 = lunes … 7 = domingo
  const remoteToday = !!me && (me.work_mode === "remote" || (me.work_mode === "hybrid" && me.remote_days.includes(isoWeekday)));
  const last = s.last_event;
  const lastIsToday = last && localDateKey(last.server_timestamp, s.timezone) === localDateKey(s.server_now, s.timezone);

  return (
    <>
      <CollaboratorHeader title={`Hola, ${s.employee_name.split(" ")[0]}`}>
        <p className="mt-1 flex items-center gap-1 text-sm text-blue-100">
          <MapPin aria-hidden="true" className="size-4" />
          {s.branch_name}
        </p>
        <div className="mt-6">
          <LiveClock serverNow={s.server_now} timeZone={s.timezone} />
        </div>
      </CollaboratorHeader>

      <div className="-mt-6 flex flex-col gap-4 px-4">
        {s.commission && (
          <Alert tone="info" title={`Comisión: ${s.commission.destination_name}`}>
            Del {rangeText(s.commission.starts_on, s.commission.ends_on)}. Registra tu asistencia estando en el destino
            (a menos de {s.commission.radius_m} m). {s.commission.arrived ? "Tu llegada ya quedó registrada." : "Aún no registras tu llegada."}
          </Alert>
        )}

        {remoteToday && !s.commission && (
          <Alert tone="info" title="Hoy: teletrabajo">
            Según tu ficha hoy trabajas a distancia. Registra tu entrada, descansos y salida como siempre; tu jornada quedará marcada como teletrabajo.
          </Alert>
        )}

        {upcoming && (
          <Alert tone="info" title={`Próxima comisión: ${upcoming.destination_name}`}>
            Del {rangeText(upcoming.starts_on, upcoming.ends_on)}. Desde el primer día registrarás tu asistencia
            en el destino (a menos de {upcoming.radius_m} m) y no en tu sucursal.{" "}
            <a
              href={mapUrl(Number(upcoming.dest_lat), Number(upcoming.dest_lng))}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary font-medium underline"
            >
              Ver destino en el mapa
            </a>
          </Alert>
        )}

        <Card className="flex flex-col items-center gap-4">
          <Badge tone={ui.tone} icon={<ui.icon aria-hidden="true" className="size-3.5" />}>
            Estado: {ui.label}
          </Badge>
          <CheckInPanel
            method={s.method}
            allowedActions={s.allowed_actions}
          />
        </Card>

        <Card>
          <dl className="grid grid-cols-1 gap-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-muted">Método de registro</dt>
              <dd className="font-medium">{METHOD_LABELS[s.method]}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-muted">Último movimiento</dt>
              <dd className="text-right font-medium">
                {last
                  ? `${eventTypeLabel[last.event_type]} · ${lastIsToday ? "hoy" : localDateKey(last.server_timestamp, s.timezone)} ${formatTime(last.server_timestamp, s.timezone)}`
                  : "Sin registros"}
              </dd>
            </div>
          </dl>
        </Card>
      </div>
    </>
  );
}

export default function InicioPage() {
  return (
    <Suspense fallback={<div className="p-8"><Spinner label="Cargando tu checador" /></div>}>
      <Checador />
    </Suspense>
  );
}
