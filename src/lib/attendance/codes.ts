import type { AttendanceEventType, RegisterAttendanceCode } from "./schemas";

export type AttendanceTone = "success" | "warning" | "danger";

/**
 * Título y tono visual para cada código de fn_register_attendance.
 * El detalle que ve el usuario es siempre el campo `message` del servidor;
 * este mapa solo da un encabezado corto y el color/icono del aviso.
 */
export const attendanceCodeUi: Record<
  RegisterAttendanceCode,
  { title: string; tone: AttendanceTone }
> = {
  accepted: { title: "Registro aceptado", tone: "success" },
  replayed: { title: "Registro aceptado", tone: "success" },
  not_authenticated: { title: "Sesión requerida", tone: "danger" },
  missing_idempotency_key: { title: "Solicitud inválida", tone: "danger" },
  no_active_employee: { title: "Cuenta sin colaborador activo", tone: "danger" },
  company_or_branch_inactive: { title: "Empresa o sucursal inactiva", tone: "danger" },
  gps_required: { title: "Ubicación requerida", tone: "warning" },
  gps_low_accuracy: { title: "Ubicación imprecisa", tone: "warning" },
  no_geofence_configured: { title: "Sucursal sin geocerca", tone: "danger" },
  outside_geofence: { title: "Fuera de la sucursal", tone: "danger" },
  qr_required: { title: "Código QR requerido", tone: "warning" },
  qr_not_found: { title: "Código QR no válido", tone: "danger" },
  qr_other_branch: { title: "QR de otra sucursal", tone: "danger" },
  qr_revoked: { title: "Código QR revocado", tone: "danger" },
  qr_expired: { title: "Código QR vencido", tone: "warning" },
  duplicate_event: { title: "Registro duplicado", tone: "warning" },
  invalid_sequence: { title: "Movimiento no permitido", tone: "warning" },
};

export const eventTypeLabel: Record<AttendanceEventType, string> = {
  check_in: "Entrada",
  break_start: "Inicio de descanso",
  break_end: "Fin de descanso",
  check_out: "Salida",
};

/** Acción sugerida al colaborador después de un rechazo (complementa el `message` del servidor). */
export const attendanceCodeHint: Partial<Record<string, string>> = {
  not_authenticated: "Vuelve a iniciar sesión.",
  no_active_employee: "Pide a tu administrador que revise tu alta.",
  company_or_branch_inactive: "Avisa a tu supervisor o administrador.",
  gps_required: "Permite el acceso a tu ubicación e intenta de nuevo.",
  gps_low_accuracy: "Sal a un lugar abierto o acércate a una ventana y vuelve a intentarlo.",
  no_geofence_configured: "Avisa a tu administrador: la sucursal no tiene área autorizada.",
  outside_geofence: "Acércate a tu sucursal y vuelve a intentarlo.",
  qr_required: "Escanea el código QR de tu sucursal.",
  qr_expired: "Escanea el código vigente que se muestra ahora.",
  duplicate_event: "Ya quedó registrado; no necesitas repetirlo.",
  invalid_sequence: "Revisa tu estado actual: la pantalla ya se actualizó.",
  rate_limited: "Espera un momento antes de intentar otra vez.",
};
