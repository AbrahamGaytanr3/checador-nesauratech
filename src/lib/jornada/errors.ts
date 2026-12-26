type DbError = { code?: string | null; message?: string | null; hint?: string | null };

export const SELF_ACTION_MESSAGE =
  "No puedes corregir ni aprobar tu propia asistencia. Pídeselo a un administrador u otro supervisor.";

/**
 * Errores de las funciones de registro de jornada (fn_*) → mensajes en español.
 * Cuando la función manda una pista (`hint`), es el mensaje más claro y se muestra tal cual.
 */
export function jornadaErrorMessage(error: DbError): string {
  const msg = error.message ?? "";
  const hint = error.hint?.trim();

  if (msg.includes("not_authenticated")) return "Tu sesión expiró. Inicia sesión de nuevo.";
  // Antes que "forbidden": el código lo contiene.
  if (msg.includes("self_action_forbidden")) return SELF_ACTION_MESSAGE;
  if (msg.includes("too_many_pending")) return hint || "Tienes demasiadas solicitudes sin resolver. Espera la respuesta de tu supervisor.";
  if (msg.includes("forbidden") || error.code === "42501") return "No tienes permiso para hacer esto.";
  if (msg.includes("outside_correction_window")) {
    return hint || "Solo puedes pedir correcciones de los últimos 15 días.";
  }
  if (msg.includes("request_already_pending")) return "Ya hay una solicitud pendiente para este registro.";
  if (msg.includes("invalid_alt_reason")) return "Elige el motivo del registro alterno.";
  if (msg.includes("invalid_alternative_event")) {
    return hint || "Ese registro alterno no es válido: revisa la fecha (máximo 31 días atrás) y la secuencia.";
  }
  if (msg.includes("incomplete_identification_data")) {
    return hint || "Faltan datos de identificación (CURP, puesto o datos de la empresa) para el reporte oficial.";
  }
  if (msg.includes("invalid_row_count")) return hint || "Envía entre 1 y 500 filas por carga.";
  if (msg.includes("no_commission_created")) {
    return "No se creó ninguna comisión: todos los colaboradores elegidos tienen una comisión que se traslapa o no están activos.";
  }
  if (msg.includes("reason_required") || msg.includes("note_required")) {
    return "Escribe un motivo de al menos 10 caracteres.";
  }
  if (msg.includes("request_not_found")) return "La solicitud ya no existe o no está a tu alcance.";
  if (msg.includes("request_not_pending") || msg.includes("already_decided")) return "Esta solicitud ya fue resuelta.";
  if (msg.includes("no_active_employee")) return "Tu cuenta no está vinculada a un colaborador activo.";
  if (msg.includes("employee_not_found")) return "No encontramos al colaborador o no está a tu alcance.";
  if (hint) return hint;
  return "No pudimos completar la acción. Intenta de nuevo en un momento.";
}
