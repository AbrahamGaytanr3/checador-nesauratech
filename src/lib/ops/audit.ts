/** Presentación legible de audit_logs (antes/después). */

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  attendance_events: "Asistencia",
  incidents: "Incidencias",
  employees: "Personal",
  branches: "Sucursales",
  user_roles: "Roles",
  schedules: "Horarios",
  employee_schedules: "Asignación de horario",
  geofences: "Geocercas",
  companies: "Empresa",
  qr_tokens: "Códigos QR",
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  insert: "Alta",
  update: "Cambio",
  delete: "Eliminación",
  manual_insert: "Registro manual",
};

const FIELD_LABELS: Record<string, string> = {
  name: "Nombre",
  full_name: "Nombre",
  employee_code: "Número",
  email: "Correo",
  status: "Estado",
  branch_id: "Sucursal",
  address: "Dirección",
  timezone: "Zona horaria",
  registration_method: "Método de registro",
  role: "Rol",
  start_time: "Entrada",
  end_time: "Salida",
  break_minutes: "Descanso (min)",
  tolerance_minutes: "Tolerancia (min)",
  days_of_week: "Días",
  active: "Activo",
  effective_from: "Vigente desde",
  effective_to: "Vigente hasta",
  schedule_id: "Horario",
  center_lat: "Latitud",
  center_lng: "Longitud",
  radius_m: "Radio (m)",
  event_type: "Movimiento",
  server_timestamp: "Hora",
  method: "Método",
  reason: "Motivo",
  void_reason: "Motivo de anulación",
  type: "Tipo",
  detail: "Detalle",
  incident_date: "Fecha",
  voided_at: "Anulado el",
  resolution_note: "Nota",
  resolved_at: "Resuelta el",
  revoked_at: "Revocado el",
  gps_max_accuracy_m: "Precisión GPS máx. (m)",
  gps_tolerance_m: "Tolerancia geocerca (m)",
  qr_ttl_seconds: "Vigencia QR (s)",
  legal_name: "Razón social",
  tax_id: "RFC",
  timezone_default: "Zona horaria",
};

/** Campos técnicos que no aportan al lector (IDs internos, marcas de tiempo automáticas, hashes). */
const HIDDEN_FIELDS = new Set([
  "id",
  "company_id",
  "created_at",
  "updated_at",
  "seq",
  "token_hash",
  "idempotency_key",
  "created_by",
  "voided_by",
  "resolved_by",
  "issued_by",
  "user_id",
  "employee_id",
  "event_id",
  "qr_token_id",
  "latitude",
  "longitude",
  "crosses_midnight",
  "deactivated_at",
]);

/** Valores de enumeraciones en español (estado, movimiento, método, rol). */
const VALUE_LABELS: Record<string, Record<string, string>> = {
  status: {
    accepted: "Aceptado",
    voided: "Anulado",
    open: "Abierta",
    resolved: "Resuelta",
    dismissed: "Descartada",
    active: "Activo",
    inactive: "Inactivo",
  },
  event_type: { check_in: "Entrada", break_start: "Inicio de descanso", break_end: "Fin de descanso", check_out: "Salida" },
  method: { gps: "GPS", qr: "QR", gps_qr: "GPS + QR", manual: "Manual" },
  registration_method: { gps: "GPS", qr: "QR", gps_qr: "GPS + QR" },
  role: { admin: "Administrador", supervisor: "Supervisor", collaborator: "Colaborador" },
  type: {
    late: "Retardo",
    missing_check_in: "Falta (sin entrada)",
    missing_check_out: "Sin salida",
    incomplete_break: "Descanso incompleto",
    manual_correction: "Corrección manual",
    other: "Otra",
  },
};

export type AuditChange = { field: string; label: string; before: string; after: string };

function show(v: unknown, field?: string): string {
  if (field && typeof v === "string") {
    const label = VALUE_LABELS[field]?.[v];
    if (label) return label;
  }
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

type JsonObject = Record<string, unknown>;
const asObject = (v: unknown): JsonObject | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as JsonObject) : null;

/**
 * Lista de cambios legibles. En altas muestra los valores iniciales;
 * en cambios solo los campos que cambiaron.
 */
export function auditChanges(beforeRaw: unknown, afterRaw: unknown): AuditChange[] {
  const before = asObject(beforeRaw) ?? {};
  const after = asObject(afterRaw) ?? {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const out: AuditChange[] = [];
  for (const field of keys) {
    if (HIDDEN_FIELDS.has(field)) continue;
    const b = show(before[field], field);
    const a = show(after[field], field);
    if (b === a) continue;
    out.push({ field, label: FIELD_LABELS[field] ?? field, before: b, after: a });
  }
  return out.sort((x, y) => x.label.localeCompare(y.label, "es"));
}
