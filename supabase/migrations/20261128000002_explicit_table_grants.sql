-- =====================================================================
-- Permisos de tabla explícitos para anon / authenticated / service_role.
--
-- Por qué: los proyectos nuevos de Supabase ya NO conceden SELECT/INSERT/
-- UPDATE/DELETE en public por defecto (solo REFERENCES, TRIGGER, TRUNCATE).
-- La migración inicial asumía el comportamiento anterior, así que en la nube
-- la app no podía leer ninguna tabla aunque RLS fuera correcto.
--
-- Principio: el mínimo necesario. RLS sigue decidiendo QUÉ filas;
-- estos permisos deciden QUÉ operaciones existen. Escrituras de asistencia,
-- QR, auditoría, intentos y suscripciones siguen siendo solo vía fn_*.
-- =====================================================================

-- TRUNCATE ignora RLS: nunca para roles de cliente. TRIGGER/REFERENCES no se usan.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- anon: nada (sin sesión no se lee ni escribe ninguna tabla).
revoke all on all tables in schema public from anon;

-- authenticated: lectura filtrada por RLS en todas las tablas.
grant select on all tables in schema public to authenticated;

-- Escrituras de administración (políticas *_write: solo admin de la empresa).
-- branches y employees sin DELETE: baja lógica obligatoria.
grant insert, update on public.branches, public.employees to authenticated;
grant insert, update, delete on public.user_roles, public.schedules,
  public.employee_schedules, public.geofences to authenticated;

-- companies, profiles e incidents conservan los UPDATE por columna de la
-- migración inicial (no se tocan aquí).

-- service_role (solo servidor; ignora RLS): acceso completo para tareas administrativas.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
