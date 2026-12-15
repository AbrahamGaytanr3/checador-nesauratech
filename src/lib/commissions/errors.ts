type DbError = { code?: string | null; message?: string | null };

/** Errores de comisiones (fn_*) → mensajes en español. */
export function commissionErrorMessage(error: DbError): string {
  const msg = error.message ?? "";
  if (msg.includes("commission_overlap") || error.code === "23P01") {
    return "Ese colaborador ya tiene una comisión vigente que se traslapa con esas fechas.";
  }
  if (msg.includes("employee_inactive")) return "El colaborador no está activo.";
  if (msg.includes("invalid_destination")) return "El nombre del destino debe tener entre 3 y 80 caracteres.";
  if (msg.includes("invalid_coordinates")) return "Revisa la ubicación del destino.";
  if (msg.includes("invalid_radius")) return "El radio debe estar entre 10 y 5000 metros.";
  if (msg.includes("invalid_timezone")) return "Zona horaria no válida.";
  if (msg.includes("invalid_dates")) {
    return "Revisa las fechas (la final no puede ser anterior, el máximo es de 121 días y no pueden ser pasadas).";
  }
  if (msg.includes("reason_required")) return "Escribe un motivo de al menos 10 caracteres.";
  if (msg.includes("no_changes")) return "Las fechas son las mismas: cámbialas para guardar.";
  if (msg.includes("commission_cancelled")) return "Una comisión cancelada no se puede editar.";
  if (msg.includes("commission_finished")) return "Una comisión terminada no se puede editar.";
  if (msg.includes("dates_exclude_events")) {
    return "Ya hay registros en esos días de la comisión. Las fechas nuevas deben incluirlos.";
  }
  if (msg.includes("invalid_shift")) {
    return "Revisa el turno: entrada y salida distintas, descanso de 0 a 240 min, tolerancia de 0 a 120 min y al menos un día.";
  }
  if (msg.includes("no_shift")) return "Esta comisión no tiene turno especial.";
  if (msg.includes("original_schedule_inactive")) {
    return "El horario actual del colaborador está desactivado. Reactívalo o asígnale otro antes de poner un turno especial.";
  }
  if (msg.includes("shift_conflict")) {
    return "Los horarios del colaborador cambiaron durante la comisión y no se pueden ajustar solos. Revisa sus horarios en su ficha.";
  }
  if (msg.includes("already_cancelled")) return "Esa comisión ya estaba cancelada.";
  if (msg.includes("forbidden") || error.code === "42501") return "No tienes permiso sobre este colaborador o comisión.";
  return "No pudimos guardar los cambios. Intenta de nuevo en un momento.";
}
