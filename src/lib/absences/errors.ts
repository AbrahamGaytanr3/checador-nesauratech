type DbError = { code?: string | null; message?: string | null };

/** Errores de ausencias y festivos (fn_*) → mensajes en español. */
export function absenceErrorMessage(error: DbError): string {
  const msg = error.message ?? "";
  if (msg.includes("absence_overlap") || error.code === "23P01") {
    return "Ya existe una ausencia pendiente o aprobada que se traslapa con esas fechas.";
  }
  if (msg.includes("type_not_allowed")) return "Ese tipo solo lo registra la gestión.";
  if (msg.includes("too_old")) return "Solo puedes solicitar fechas de los últimos 30 días en adelante.";
  if (msg.includes("invalid_dates")) return "Revisa las fechas (la final no puede ser anterior y el máximo es de 121 días).";
  if (msg.includes("reason_required")) return "Escribe un motivo de al menos 5 caracteres.";
  if (msg.includes("note_required")) return "Indica el motivo (mínimo 5 caracteres).";
  if (msg.includes("invalid_document")) return "El comprobante no es válido para esta ausencia.";
  if (msg.includes("not_pending")) return "Esa solicitud ya fue resuelta.";
  if (msg.includes("not_cancellable")) return "Esa ausencia ya no se puede cancelar.";
  if (msg.includes("cannot_decide_own")) return "No puedes resolver tu propia solicitud.";
  if (msg.includes("no_active_employee")) return "Tu cuenta no está vinculada a un colaborador activo.";
  if (msg.includes("holiday_exists")) return "Esa fecha ya es festivo (oficial o ya registrado).";
  if (msg.includes("invalid_name")) return "El nombre debe tener entre 3 y 80 caracteres.";
  if (msg.includes("invalid_date")) return "La fecha está fuera del rango permitido.";
  if (msg.includes("forbidden") || error.code === "42501") return "No tienes permiso sobre este colaborador, sucursal o registro.";
  return "No pudimos guardar los cambios. Intenta de nuevo en un momento.";
}
