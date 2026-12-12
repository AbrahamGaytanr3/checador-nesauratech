/**
 * Las invitaciones enviadas desde el panel de Supabase no llevan `redirectTo`, así que regresan a la
 * raíz del sitio con la sesión (o un error) en el fragmento: "/#access_token=…" o "/#error=…".
 * Esta función decide si la portada debe reenviar ese fragmento a /bienvenida, que sí lo procesa.
 * Devuelve siempre una ruta interna fija (sin redirecciones abiertas) o null si no aplica.
 */
export function inviteHashRedirect(hash: string): string | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const hasSession = params.has("access_token") && params.has("refresh_token");
  const hasAuthError = params.has("error_description") || params.has("error_code");
  if (!hasSession && !hasAuthError) return null;
  return `/bienvenida#${raw}`;
}
