import { z } from "zod";
import { attendanceEventTypeSchema, type RegisterAttendanceCode } from "./schemas";

/** Cuerpo de POST /api/attendance. La validez del registro la decide fn_register_attendance. */
export const registerRequestSchema = z.object({
  eventType: attendanceEventTypeSchema,
  idempotencyKey: z.uuid(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accuracyM: z.number().min(0).max(100_000).optional(),
  qrToken: z
    .string()
    .regex(/^[0-9a-f]{64}$/i)
    .optional(),
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

/** Código HTTP para cada respuesta del servidor. El cuerpo siempre trae {ok, code, message}. */
export function httpStatusFor(code: RegisterAttendanceCode): number {
  switch (code) {
    case "accepted":
    case "replayed":
      return 200;
    case "not_authenticated":
      return 401;
    case "no_active_employee":
    case "company_or_branch_inactive":
      return 403;
    case "missing_idempotency_key":
      return 400;
    case "duplicate_event":
    case "invalid_sequence":
      return 409;
    default:
      // GPS, geocerca y QR: la solicitud es válida pero no cumple las reglas.
      return 422;
  }
}
