type DbError = { code?: string | null; message?: string | null };

/** Traduce errores de la BD (RLS, triggers, fn_*) a mensajes en español para la interfaz. */
export function dbErrorMessage(error: DbError): string {
  const msg = error.message ?? "";
  if (msg.includes("last_admin")) {
    return "La empresa debe conservar al menos un administrador activo. Nombra a otro administrador primero.";
  }
  if (msg.includes("no_account")) return "Esta persona aún no tiene cuenta. Invítala primero.";
  if (msg.includes("scope_only_for_supervisor")) {
    return "Solo un supervisor puede limitarse a una sucursal.";
  }
  if (msg.includes("employee_not_found") || error.code === "42501") {
    return "No tienes permiso para modificar este registro.";
  }
  if (error.code === "22023" || /time ?zone/i.test(msg)) return "Zona horaria inválida.";
  if (error.code === "23503") return "La sucursal elegida no pertenece a tu empresa.";
  if (error.code === "23514") return "Algún valor está fuera del rango permitido.";
  if (error.code === "23505") return "Ya existe un registro con esos datos.";
  return "No pudimos guardar los cambios. Intenta de nuevo en un momento.";
}
