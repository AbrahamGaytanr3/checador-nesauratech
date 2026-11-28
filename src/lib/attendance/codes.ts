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
