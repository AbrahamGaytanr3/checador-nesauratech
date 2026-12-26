import { z } from "zod";

/** Validación de solicitudes de corrección y registro alterno. El servidor (fn_*) es la fuente de verdad. */

const uuid = z.uuid({ error: "Selección inválida." });
const reason = z
  .string()
  .trim()
  .min(10, { error: "Escribe un motivo de al menos 10 caracteres." })
  .max(500, { error: "Motivo: máximo 500 caracteres." });

export const EVENT_TYPES = ["check_in", "break_start", "break_end", "check_out"] as const;
const eventType = z.enum(EVENT_TYPES, { error: "Elige el tipo de movimiento." });

export const CORRECTION_KINDS = ["clarify", "void", "add"] as const;
export type CorrectionKind = (typeof CORRECTION_KINDS)[number];
export const CORRECTION_KIND_LABELS: Record<CorrectionKind, string> = {
  clarify: "Aclaración",
  void: "Anular un registro",
  add: "Agregar un registro faltante",
};

export const CORRECTION_WINDOW_DAYS = 15;

export const requestCorrectionSchema = z
  .object({
    workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Fecha inválida." }),
    kind: z.enum(CORRECTION_KINDS, { error: "Elige qué quieres solicitar." }),
    reason,
    eventId: z.preprocess((v) => (v === "" ? undefined : v), uuid.optional()),
    eventType: z.preprocess((v) => (v === "" ? undefined : v), eventType.optional()),
    time: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Escribe la hora (HH:MM)." }).optional(),
    ),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "void" && !v.eventId) {
      ctx.addIssue({ code: "custom", path: ["eventId"], message: "Elige el registro que quieres anular." });
    }
    if (v.kind === "add") {
      if (!v.eventType) ctx.addIssue({ code: "custom", path: ["eventType"], message: "Elige el tipo de movimiento." });
      if (!v.time) ctx.addIssue({ code: "custom", path: ["time"], message: "Escribe la hora (HH:MM)." });
    }
  });

export const decideCorrectionSchema = z
  .object({
    requestId: uuid,
    approve: z.enum(["1", "0"]),
    note: z.preprocess((v) => (typeof v === "string" ? v.trim() : v), z.string().max(500).optional()),
  })
  .superRefine((v, ctx) => {
    if (v.approve === "0" && (v.note ?? "").length < 10) {
      ctx.addIssue({ code: "custom", path: ["note"], message: "Para rechazar escribe un motivo de al menos 10 caracteres." });
    }
  });

export const ALT_REASONS = ["no_network", "no_power", "device_failure"] as const;
export type AltReason = (typeof ALT_REASONS)[number];
export const ALT_REASON_LABELS: Record<AltReason, string> = {
  no_network: "Sin conexión de red",
  no_power: "Sin energía eléctrica",
  device_failure: "Falla del dispositivo",
};

export const alternativeSchema = z.object({
  employeeId: uuid,
  eventType,
  localDateTime: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, { error: "Escribe la fecha y hora en que ocurrió." }),
  altReason: z.enum(ALT_REASONS, { error: "Elige el motivo del registro alterno." }),
  note: reason,
});
