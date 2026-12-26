import { SELF_ACTION_MESSAGE } from "@/lib/jornada/errors";

type DbError = { code?: string | null; message?: string | null };

/** Errores de horarios, asignaciones, correcciones e incidencias → mensajes en español. */
export function opsErrorMessage(error: DbError): string {
  const msg = error.message ?? "";
  if (error.code === "23P01") {
    return "Ese horario se cruza con otra asignación del colaborador (mismas fechas y algún mismo día de la semana). Termina la vigencia anterior o elige un horario con otros días.";
  }
  if (msg.includes("schedule_other_branch")) return "Ese horario pertenece a otra sucursal.";
  if (msg.includes("schedule_inactive")) return "Ese horario está desactivado.";
  if (msg.includes("reason_required")) return "El motivo debe tener al menos 10 caracteres.";
  if (msg.includes("note_required")) return "La nota debe tener al menos 5 caracteres.";
  if (msg.includes("already_voided")) return "Ese registro ya estaba anulado.";
  if (msg.includes("already_closed")) return "Esa incidencia ya estaba cerrada.";
  if (msg.includes("invalid_manual_event")) return "La fecha y hora no pueden estar en el futuro.";
  // Antes que "forbidden": el código lo contiene.
  if (msg.includes("self_action_forbidden")) return SELF_ACTION_MESSAGE;
  if (msg.includes("forbidden") || error.code === "42501") {
    return "No tienes permiso sobre este colaborador o registro.";
  }
  if (error.code === "23503") return "El horario o el colaborador no pertenecen a tu empresa.";
  if (error.code === "23514") return "Algún valor está fuera del rango permitido.";
  return "No pudimos guardar los cambios. Intenta de nuevo en un momento.";
}
