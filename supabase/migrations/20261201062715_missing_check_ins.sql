-- =====================================================================
-- Etapa 6A (decisión del 1-dic-2026): las FALTAS se registran como
-- incidencias `missing_check_in`.
--
-- Falta = el colaborador activo tenía horario ese día (asignación vigente,
-- horario activo y día laboral) y terminó su turno sin ninguna entrada
-- aceptada en la ventana del turno (misma regla que fn_daily_attendance,
-- incluidos turnos nocturnos). Se genera una sola vez por colaborador y día;
-- si un supervisor la descarta, no se vuelve a crear.
-- Solo la ejecuta el servidor (pg_cron / service_role).
-- =====================================================================

create unique index incidents_missing_check_in_once
  on public.incidents (employee_id, incident_date) where type = 'missing_check_in';

create or replace function public.fn_detect_missing_check_ins(p_days integer default 2)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  -- Revisa los últimos p_days días más hoy: si la tarea dejó de correr un rato,
  -- se pone al día sin rellenar historia antigua.
  if p_days is null or p_days not between 0 and 7 then
    raise exception 'invalid_days' using errcode = '22023';
  end if;

  insert into public.incidents (company_id, employee_id, incident_date, type, detail)
  select e.company_id, r.employee_id, d.day, 'missing_check_in',
         'Sin entrada en su turno ' || to_char(r.start_time, 'HH24:MI') || '–' || to_char(r.end_time, 'HH24:MI') || '.'
    from (select g::date as day
            from generate_series(current_date - p_days, current_date, interval '1 day') g) d
    cross join lateral public.fn_daily_attendance(d.day, null) r
    join public.employees e on e.id = r.employee_id
    join public.branches b  on b.id = r.branch_id and b.status = 'active'
    join public.companies c on c.id = e.company_id and c.status = 'active'
   where r.schedule_id is not null
     and r.check_in_id is null
     -- El turno ya terminó (salida programada, +1 día si cruza medianoche).
     and r.expected_start
         + (r.end_time - r.start_time)
         + case when r.crosses_midnight then interval '1 day' else interval '0' end
         < now()
  on conflict do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke execute on function public.fn_detect_missing_check_ins(integer) from public, anon, authenticated;
grant execute on function public.fn_detect_missing_check_ins(integer) to service_role;

-- Programación horaria (minuto 12). Sin pg_cron (PostgreSQL local) solo avisa.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $sql$
      select cron.schedule(
        'detect-missing-check-ins',
        '12 * * * *',
        'select public.fn_detect_missing_check_ins(2)'
      )
    $sql$;
  else
    raise notice 'pg_cron no disponible: programa fn_detect_missing_check_ins fuera de la base';
  end if;
end $$;
