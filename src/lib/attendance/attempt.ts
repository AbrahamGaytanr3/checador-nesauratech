import type { AttendanceEventType } from "./schemas";

/**
 * Un intento de registro: la llave de idempotencia se genera al pulsar el botón y se
 * reutiliza en cada reintento del MISMO intento, así el servidor responde `replayed`
 * en vez de crear un segundo evento.
 */
export type Attempt = { eventType: AttendanceEventType; idempotencyKey: string };

export function startAttempt(
  current: Attempt | null,
  eventType: AttendanceEventType,
  newKey: () => string = () => crypto.randomUUID(),
): Attempt {
  // Un reintento del mismo movimiento pendiente conserva la llave.
  if (current && current.eventType === eventType) return current;
  return { eventType, idempotencyKey: newKey() };
}

/**
 * ¿Se termina el intento? Solo cuando el servidor respondió de forma definitiva
 * (aceptado o rechazado). Con error de red, tiempo agotado o 5xx se conserva para reintentar.
 */
export function attemptIsSettled(outcome: "ok" | "rejected" | "network_error"): boolean {
  return outcome !== "network_error";
}
