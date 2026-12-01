-- =====================================================================
-- Etapa 6A — Programa fn_detect_open_shifts(16) cada hora con pg_cron.
-- Si pg_cron no está disponible (p. ej. PostgreSQL local de pruebas) solo
-- avisa: la alternativa es una Edge Function programada que llame a la
-- función con service_role (ver docs/BASE_DE_DATOS.md).
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron with schema pg_catalog';
    -- cron.schedule con el mismo nombre reemplaza la tarea (idempotente).
    execute $sql$
      select cron.schedule(
        'detect-open-shifts',
        '7 * * * *',
        'select public.fn_detect_open_shifts(16)'
      )
    $sql$;
  else
    raise notice 'pg_cron no disponible: programa fn_detect_open_shifts fuera de la base';
  end if;
end $$;
