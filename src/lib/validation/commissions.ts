import { z } from "zod";
import { MEXICO_TIMEZONES } from "@/lib/validation/auth";

/** Validación de comisiones (etapa 11). El servidor (fn_create_commission / fn_cancel_commission) es la fuente de verdad. */

export const COMMISSION_STATUSES = ["active", "cancelled"] as const;
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];
export const COMMISSION_STATUS_LABELS: Record<CommissionStatus, string> = {
  active: "Vigente",
  cancelled: "Cancelada",
};

const uuid = z.uuid({ error: "Selección inválida." });
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Fecha inválida." });

const coordinate = (min: number, max: number, label: string) =>
  z.coerce
    .number({ error: `Escribe la ${label}.` })
    .min(min, { error: `La ${label} debe estar entre ${min} y ${max}.` })
    .max(max, { error: `La ${label} debe estar entre ${min} y ${max}.` });

const TIMEZONES = MEXICO_TIMEZONES.map((t) => t.value) as [string, ...string[]];

function datesOk(v: { startsOn: string; endsOn: string }): boolean {
  const s = Date.parse(`${v.startsOn}T00:00:00Z`);
  const e = Date.parse(`${v.endsOn}T00:00:00Z`);
  return !Number.isNaN(s) && !Number.isNaN(e) && e >= s && (e - s) / 86_400_000 <= 120;
}

export const createCommissionSchema = z
  .object({
    employeeId: uuid,
    destinationName: z
      .string()
      .trim()
      .min(3, { error: "El destino debe tener al menos 3 caracteres." })
      .max(80, { error: "Destino: máximo 80 caracteres." }),
    destLat: coordinate(-90, 90, "latitud"),
    destLng: coordinate(-180, 180, "longitud"),
    radiusM: z.coerce
      .number({ error: "Escribe el radio." })
      .int({ error: "El radio debe ser un número entero de metros." })
      .min(10, { error: "El radio debe estar entre 10 y 5000 m." })
      .max(5000, { error: "El radio debe estar entre 10 y 5000 m." }),
    timezone: z.enum(TIMEZONES, { error: "Elige la zona horaria." }),
    startsOn: dateKey,
    endsOn: dateKey,
    notes: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? null : v),
      z.string().trim().max(500, { error: "Notas: máximo 500 caracteres." }).nullable().optional(),
    ),
  })
  .refine(datesOk, {
    path: ["endsOn"],
    error: "La fecha final debe ser igual o posterior a la inicial (máximo 121 días).",
  });
export type CreateCommissionInput = z.infer<typeof createCommissionSchema>;

/** Varios colaboradores para la misma comisión (hasta 100). Los ids llegan como "id1,id2,...". */
export const MAX_COMMISSION_BATCH = 100;
export const createCommissionBatchSchema = z
  .object({
    employeeIds: z
      .string()
      .transform((v) => [...new Set(v.split(",").map((x) => x.trim()).filter(Boolean))])
      .pipe(
        z
          .array(uuid)
          .min(1, { error: "Elige al menos un colaborador." })
          .max(MAX_COMMISSION_BATCH, { error: `Elige como máximo ${MAX_COMMISSION_BATCH} colaboradores.` }),
      ),
    destinationName: createCommissionSchema.shape.destinationName,
    destLat: createCommissionSchema.shape.destLat,
    destLng: createCommissionSchema.shape.destLng,
    radiusM: createCommissionSchema.shape.radiusM,
    timezone: createCommissionSchema.shape.timezone,
    startsOn: dateKey,
    endsOn: dateKey,
    notes: createCommissionSchema.shape.notes,
  })
  .refine(datesOk, {
    path: ["endsOn"],
    error: "La fecha final debe ser igual o posterior a la inicial (máximo 121 días).",
  });

export const cancelCommissionGroupSchema = z.object({
  groupId: uuid,
  reason: z
    .string()
    .trim()
    .min(10, { error: "Escribe un motivo de al menos 10 caracteres." })
    .max(500, { error: "Motivo: máximo 500 caracteres." }),
});

export const cancelCommissionSchema = z.object({
  commissionId: uuid,
  reason: z
    .string()
    .trim()
    .min(10, { error: "Escribe un motivo de al menos 10 caracteres." })
    .max(500, { error: "Motivo: máximo 500 caracteres." }),
});

export const updateCommissionDatesSchema = z
  .object({
    commissionId: uuid,
    startsOn: dateKey,
    endsOn: dateKey,
    reason: z
      .string()
      .trim()
      .min(10, { error: "Escribe un motivo de al menos 10 caracteres." })
      .max(500, { error: "Motivo: máximo 500 caracteres." }),
  })
  .refine(datesOk, {
    path: ["endsOn"],
    error: "La fecha final debe ser igual o posterior a la inicial (máximo 121 días).",
  });

// ───────────────────────── Turno especial (opción A) ─────────────────────────
// Es un horario normal que rige solo durante la comisión. El servidor (fn_set_commission_shift) valida de nuevo.
const timeHHMM = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: `${label}: usa el formato HH:MM.` });

export const shiftFieldsSchema = z
  .object({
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
export type ShiftFields = z.infer<typeof shiftFieldsSchema>;

export const commissionShiftSchema = z
  .object({ commissionId: uuid })
  .and(shiftFieldsSchema);

export const clearCommissionShiftSchema = z.object({ commissionId: uuid });

export const SHIFT_DEFAULTS = {
  startTime: "09:00",
  endTime: "18:00",
  breakMinutes: "60",
  toleranceMinutes: "10",
  days: [1, 2, 3, 4, 5],
} as const;
