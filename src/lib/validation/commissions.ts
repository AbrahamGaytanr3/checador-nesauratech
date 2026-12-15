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
