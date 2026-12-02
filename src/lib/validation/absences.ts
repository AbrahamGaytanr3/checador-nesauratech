import { z } from "zod";

/** Validación y etiquetas de ausencias y festivos (etapa 8). El servidor (fn_*) es la fuente de verdad. */

export const ABSENCE_TYPES = [
  "vacation",
  "paid_leave",
  "unpaid_leave",
  "medical_leave",
  "unjustified_absence",
] as const;
export type AbsenceType = (typeof ABSENCE_TYPES)[number];

/** El colaborador puede solicitar todos menos la falta injustificada. */
export const REQUESTABLE_TYPES = ABSENCE_TYPES.filter((t) => t !== "unjustified_absence");

export const ABSENCE_TYPE_LABELS: Record<AbsenceType, string> = {
  vacation: "Vacación",
  paid_leave: "Permiso con goce",
  unpaid_leave: "Permiso sin goce",
  medical_leave: "Incapacidad",
  unjustified_absence: "Falta injustificada",
};

export const ABSENCE_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type AbsenceStatus = (typeof ABSENCE_STATUSES)[number];
export const ABSENCE_STATUS_LABELS: Record<AbsenceStatus, string> = {
  pending: "Pendiente",
  approved: "Aprobada",
  rejected: "Rechazada",
  cancelled: "Cancelada",
};

/** Tipos de día especial que devuelven los reportes (ausencias + festivo). */
export const SPECIAL_DAY_LABELS: Record<string, string> = {
  ...ABSENCE_TYPE_LABELS,
  holiday: "Festivo",
};

/** Tamaño máximo y tipo del comprobante médico (se valida también en el bucket y en el servidor). */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

const uuid = z.uuid({ error: "Selección inválida." });
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Fecha inválida." });
const reason = z
  .string()
  .trim()
  .min(5, { error: "Escribe un motivo de al menos 5 caracteres." })
  .max(500, { error: "Motivo: máximo 500 caracteres." });

function datesOk(v: { startDate: string; endDate: string }): boolean {
  const s = Date.parse(`${v.startDate}T00:00:00Z`);
  const e = Date.parse(`${v.endDate}T00:00:00Z`);
  return !Number.isNaN(s) && !Number.isNaN(e) && e >= s && (e - s) / 86_400_000 <= 120;
}
const datesMsg = { path: ["endDate"], error: "La fecha final debe ser igual o posterior a la inicial (máximo 121 días)." };

export const requestAbsenceSchema = z
  .object({
    type: z.enum(REQUESTABLE_TYPES, { error: "Elige el tipo de ausencia." }),
    startDate: dateKey,
    endDate: dateKey,
    reason,
  })
  .refine(datesOk, datesMsg);
export type RequestAbsenceInput = z.infer<typeof requestAbsenceSchema>;

export const registerAbsenceSchema = z
  .object({
    employeeId: uuid,
    type: z.enum(ABSENCE_TYPES, { error: "Elige el tipo de ausencia." }),
    startDate: dateKey,
    endDate: dateKey,
    reason,
  })
  .refine(datesOk, datesMsg);
export type RegisterAbsenceInput = z.infer<typeof registerAbsenceSchema>;

export const decideAbsenceSchema = z
  .object({
    absenceId: uuid,
    approve: z.enum(["true", "false"]).transform((v) => v === "true"),
    note: z.string().trim().max(500, { error: "Nota: máximo 500 caracteres." }).optional(),
  })
  .refine((v) => v.approve || (v.note ?? "").length >= 5, {
    path: ["note"],
    error: "Indica el motivo del rechazo (mínimo 5 caracteres).",
  });

export const cancelAbsenceSchema = z.object({
  absenceId: uuid,
  reason: z.string().trim().max(500).optional(),
});

export const holidaySchema = z.object({
  branchId: z.preprocess((v) => (v === "" || v === undefined ? null : v), uuid.nullable()),
  date: dateKey,
  name: z
    .string()
    .trim()
    .min(3, { error: "El nombre debe tener al menos 3 caracteres." })
    .max(80, { error: "Nombre: máximo 80 caracteres." }),
});

export const removeHolidaySchema = z.object({ holidayId: uuid });
