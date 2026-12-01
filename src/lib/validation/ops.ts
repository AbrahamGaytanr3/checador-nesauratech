import { z } from "zod";

/** Validación de horarios, incidencias, correcciones y filtros (etapa 6A). */

const uuid = z.uuid({ error: "Selección inválida." });
const emptyToNull = (v: unknown) =>
  v === undefined || (typeof v === "string" && v.trim() === "") ? null : v;
const timeHHMM = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: `${label}: usa el formato HH:MM.` });
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Fecha inválida." });

export const DAY_LABELS: Record<number, string> = {
  1: "Lun",
  2: "Mar",
  3: "Mié",
  4: "Jue",
  5: "Vie",
  6: "Sáb",
  7: "Dom",
};

export const scheduleSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, { error: "El nombre debe tener al menos 2 caracteres." })
      .max(80, { error: "Nombre: máximo 80 caracteres." }),
    branchId: z.preprocess(emptyToNull, uuid.nullable()),
    startTime: timeHHMM("Entrada"),
    endTime: timeHHMM("Salida"),
    breakMinutes: z.coerce
      .number({ error: "Escribe los minutos de descanso." })
      .int({ error: "Usa minutos enteros." })
      .min(0, { error: "Descanso: mínimo 0 minutos." })
      .max(240, { error: "Descanso: máximo 240 minutos." }),
    toleranceMinutes: z.coerce
      .number({ error: "Escribe la tolerancia." })
      .int({ error: "Usa minutos enteros." })
      .min(0, { error: "Tolerancia: mínimo 0 minutos." })
      .max(120, { error: "Tolerancia: máximo 120 minutos." }),
    days: z
      .array(z.coerce.number().int().min(1).max(7))
      .min(1, { error: "Elige al menos un día." })
      .transform((d) => [...new Set(d)].sort((a, b) => a - b)),
  })
  .refine((s) => s.startTime !== s.endTime, {
    path: ["endTime"],
    error: "La salida no puede ser a la misma hora que la entrada.",
  });
export type ScheduleInput = z.infer<typeof scheduleSchema>;

/** `end <= start` significa que el turno termina al día siguiente (RN-08). */
export function crossesMidnight(startTime: string, endTime: string): boolean {
  return endTime.slice(0, 5) <= startTime.slice(0, 5);
}

/** Duración del turno en minutos (considera el cruce de medianoche). */
export function shiftMinutes(startTime: string, endTime: string): number {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const diff = toMin(endTime) - toMin(startTime);
  return diff > 0 ? diff : diff + 24 * 60;
}

export function daysLabel(days: readonly number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.join() === "1,2,3,4,5") return "Lunes a viernes";
  if (sorted.join() === "1,2,3,4,5,6") return "Lunes a sábado";
  if (sorted.length === 7) return "Todos los días";
  return sorted.map((d) => DAY_LABELS[d]).join(", ");
}

export const assignmentSchema = z
  .object({
    employeeId: uuid,
    scheduleId: uuid,
    effectiveFrom: dateKey,
    effectiveTo: z.preprocess(emptyToNull, dateKey.nullable()),
  })
  .refine((a) => !a.effectiveTo || a.effectiveTo >= a.effectiveFrom, {
    path: ["effectiveTo"],
    error: "El fin de la vigencia no puede ser antes del inicio.",
  });

export const endAssignmentSchema = z.object({ id: uuid, effectiveTo: dateKey });

export const REASON_MIN = 10;
const reason = z
  .string()
  .trim()
  .min(REASON_MIN, { error: `El motivo debe tener al menos ${REASON_MIN} caracteres.` })
  .max(500, { error: "Motivo: máximo 500 caracteres." });

export const voidEventSchema = z.object({ eventId: uuid, reason });

export const manualEventSchema = z.object({
  employeeId: uuid,
  eventType: z.enum(["check_in", "break_start", "break_end", "check_out"], {
    error: "Elige el tipo de movimiento.",
  }),
  localDateTime: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/, { error: "Elige fecha y hora." }),
  reason,
});

export const NOTE_MIN = 5;
export const resolveIncidentSchema = z.object({
  id: uuid,
  status: z.enum(["resolved", "dismissed"], { error: "Elige resolver o descartar." }),
  note: z
    .string()
    .trim()
    .min(NOTE_MIN, { error: `La nota debe tener al menos ${NOTE_MIN} caracteres.` })
    .max(500, { error: "Nota: máximo 500 caracteres." }),
});

export const INCIDENT_TYPES = [
  "late",
  "missing_check_in",
  "missing_check_out",
  "incomplete_break",
  "manual_correction",
  "other",
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const INCIDENT_TYPE_LABELS: Record<IncidentType, string> = {
  late: "Retardo",
  missing_check_in: "Falta (sin entrada)",
  missing_check_out: "Sin salida",
  incomplete_break: "Descanso incompleto",
  manual_correction: "Corrección manual",
  other: "Otra",
};

export const INCIDENT_STATUS_LABELS = {
  open: "Abierta",
  resolved: "Resuelta",
  dismissed: "Descartada",
} as const;

const optionalParam = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (Array.isArray(v) ? v[0] : v === "" ? undefined : v), schema.optional().catch(undefined));

export const incidentFiltersSchema = z.object({
  tipo: optionalParam(z.enum(INCIDENT_TYPES)),
  estado: optionalParam(z.enum(["open", "resolved", "dismissed", "todas"])),
  sucursal: optionalParam(z.uuid()),
  desde: optionalParam(dateKey),
  hasta: optionalParam(dateKey),
});
export type IncidentFilters = z.infer<typeof incidentFiltersSchema>;

export const AUDIT_ENTITIES = [
  "attendance_events",
  "incidents",
  "employees",
  "branches",
  "user_roles",
  "schedules",
  "employee_schedules",
  "geofences",
  "companies",
  "qr_tokens",
] as const;

export const auditFiltersSchema = z.object({
  entidad: optionalParam(z.enum(AUDIT_ENTITIES)),
  desde: optionalParam(dateKey),
  hasta: optionalParam(dateKey),
  pagina: optionalParam(z.coerce.number().int().min(1).max(500)),
});
export type AuditFilters = z.infer<typeof auditFiltersSchema>;

export const panelParamsSchema = z.object({
  sucursal: optionalParam(z.uuid()),
  fecha: optionalParam(dateKey),
});
