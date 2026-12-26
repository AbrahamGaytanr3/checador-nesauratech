-- Solo lectura. Correr ANTES y DESPUÉS de migrar y comparar: los conteos y la huella de asistencia deben ser iguales.
select
  (select count(*) from public.companies)         as empresas,
  (select count(*) from public.employees)         as colaboradores,
  (select count(*) from public.user_roles)        as roles,
  (select count(*) from public.attendance_events) as eventos,
  (select count(*) from public.incidents)         as incidencias,
  (select count(*) from public.commissions)       as comisiones,
  (select md5(coalesce(string_agg(id::text || event_type || server_timestamp || status, ',' order by id), ''))
     from public.attendance_events)               as huella_asistencia;
