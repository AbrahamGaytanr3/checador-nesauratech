import { z } from "zod";

/**
 * Esquemas Zod de las respuestas de las funciones RPC de asistencia.
 * La base de datos es la fuente de verdad: aquí solo se valida la forma
 * para que la interfaz nunca confíe en un JSON inesperado.
 */

export const attendanceEventTypeSchema = z.enum([
  "check_in",
  "break_start",
  "break_end",
  "check_out",
]);
export type AttendanceEventType = z.infer<typeof attendanceEventTypeSchema>;

export const registrationMethodSchema = z.enum(["gps", "qr", "gps_qr"]);
export type RegistrationMethod = z.infer<typeof registrationMethodSchema>;

export const attendanceStateSchema = z.enum(["off", "working", "on_break"]);
export type AttendanceState = z.infer<typeof attendanceStateSchema>;

/** Códigos de rechazo que devuelve fn_register_attendance (ver CLAUDE.md §4). */
export const rejectionCodeSchema = z.enum([
  "not_authenticated",
  "missing_idempotency_key",
  "no_active_employee",
  "company_or_branch_inactive",
  "gps_required",
  "gps_low_accuracy",
  "no_geofence_configured",
  "outside_geofence",
  "qr_required",
  "qr_not_found",
  "qr_other_branch",
  "qr_revoked",
  "qr_expired",
  "duplicate_event",
  "invalid_sequence",
]);
export type RejectionCode = z.infer<typeof rejectionCodeSchema>;

export const acceptedCodeSchema = z.enum(["accepted", "replayed"]);
export type AcceptedCode = z.infer<typeof acceptedCodeSchema>;

export type RegisterAttendanceCode = AcceptedCode | RejectionCode;

const timestampSchema = z.string().min(1);

const registerAcceptedSchema = z.object({
  ok: z.literal(true),
  code: acceptedCodeSchema,
  event_id: z.uuid(),
  event_type: attendanceEventTypeSchema,
  server_timestamp: timestampSchema,
  timezone: z.string().min(1),
  local_time: z.string().optional(),
  method: z.enum(["gps", "qr", "gps_qr", "manual"]).optional(),
  message: z.string().min(1),
});

const registerRejectedSchema = z.object({
  ok: z.literal(false),
  code: rejectionCodeSchema,
  message: z.string().min(1),
  method: registrationMethodSchema.nullish(),
});

export const registerAttendanceResponseSchema = z.discriminatedUnion("ok", [
  registerAcceptedSchema,
  registerRejectedSchema,
]);
export type RegisterAttendanceResponse = z.infer<typeof registerAttendanceResponseSchema>;

export const myAttendanceStateSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    employee_id: z.uuid(),
    employee_name: z.string(),
    branch_id: z.uuid(),
    branch_name: z.string(),
    timezone: z.string().min(1),
    method: registrationMethodSchema,
    state: attendanceStateSchema,
    allowed_actions: z.array(attendanceEventTypeSchema),
    last_event: z
      .object({ event_type: attendanceEventTypeSchema, server_timestamp: timestampSchema })
      .nullable(),
    server_now: timestampSchema,
  }),
  z.object({ ok: z.literal(false), code: z.literal("no_employee") }),
]);
export type MyAttendanceState = z.infer<typeof myAttendanceStateSchema>;

/** Resultado de parseo: una respuesta malformada se convierte en un error explícito, nunca en éxito. */
export type ParseResult<T> = { success: true; data: T } | { success: false; error: string };

function parseWith<T>(schema: z.ZodType<T>, raw: unknown, label: string): ParseResult<T> {
  const result = schema.safeParse(raw);
  if (result.success) return { success: true, data: result.data };
  return {
    success: false,
    error: `Respuesta inesperada del servidor (${label}). Intenta de nuevo o contacta a soporte.`,
  };
}

export function parseRegisterAttendanceResponse(
  raw: unknown,
): ParseResult<RegisterAttendanceResponse> {
  return parseWith(registerAttendanceResponseSchema, raw, "registro");
}

export function parseMyAttendanceState(raw: unknown): ParseResult<MyAttendanceState> {
  return parseWith(myAttendanceStateSchema, raw, "estado");
}
