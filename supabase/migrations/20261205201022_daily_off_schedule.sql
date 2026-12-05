-- Etapa 8.1: el panel diario muestra también las entradas hechas fuera de la ventana del horario.
-- Antes, una entrada fuera de [inicio - 4 h, fin) quedaba guardada pero invisible ("Sin registro").
-- Ahora, si no hay entrada dentro de la ventana, se toma la primera entrada del día local de la
-- sucursal y se marca off_schedule = true (sin calcular retardo). Se excluye lo que pertenece a la
-- jornada nocturna del día anterior.
drop function if exists public.fn_daily_attendance(date, uuid);

create function public.fn_daily_attendance(p_date date, p_branch_id uuid default null)
 returns table(employee_id uuid, employee_code text, full_name text, branch_id uuid, branch_name text,
   timezone text, schedule_id uuid, schedule_name text, start_time time, end_time time,
   crosses_midnight boolean, tolerance_minutes integer, expected_start timestamptz,
   check_in_id uuid, check_in_at timestamptz, check_in_method attendance_method,
   last_event_type attendance_event_type, last_event_at timestamptz, check_out_at timestamptz,
   state text, late_minutes integer, is_late boolean, open_incidents integer, off_schedule boolean)
 language sql stable
 set search_path to 'public'
as $function$
  with emp as (
    select e.id, e.employee_code, e.full_name, e.branch_id, b.name as branch_name,
           coalesce(b.timezone, c.timezone_default) as tz
      from public.employees e
      join public.branches b  on b.id = e.branch_id
      join public.companies c on c.id = e.company_id
     where e.status = 'active'
       and (p_branch_id is null or e.branch_id = p_branch_id)
  ),
  sch as (
    select emp.*, s.id as schedule_id, s.name as schedule_name, s.start_time, s.end_time,
           s.crosses_midnight, s.tolerance_minutes,
           ((p_date + s.start_time) at time zone emp.tz) as expected_start,
           ((p_date + s.end_time
               + case when s.crosses_midnight then interval '1 day' else interval '0' end)
             at time zone emp.tz) as expected_end,
           -- fin de la jornada nocturna del día anterior (solo si el horario cruza medianoche)
           case when s.crosses_midnight
                then ((p_date + s.end_time) at time zone emp.tz) end as prev_end
      from emp
      left join lateral (
        select s.*
          from public.employee_schedules es
          join public.schedules s on s.id = es.schedule_id
         where es.employee_id = emp.id
           and p_date >= es.effective_from
           and (es.effective_to is null or p_date <= es.effective_to)
           and s.active
           and extract(isodow from p_date)::smallint = any (s.days_of_week)
         order by es.effective_from desc
         limit 1
      ) s on true
  ),
  win as (
    select sch.*,
           coalesce(sch.expected_start - interval '4 hours', (p_date::timestamp at time zone sch.tz)) as w_from,
           coalesce(sch.expected_end, ((p_date + 1)::timestamp at time zone sch.tz)) as w_to,
           (p_date::timestamp at time zone sch.tz) as d_from,
           ((p_date + 1)::timestamp at time zone sch.tz) as d_to
      from sch
  ),
  picked as (
    select w.*, ci.id as ci_id, ci.server_timestamp as ci_ts, ci.method as ci_method, ci.seq as ci_seq,
           (ci.id is not null and not (ci.server_timestamp >= w.w_from and ci.server_timestamp < w.w_to)) as ci_off
      from win w
      left join lateral (
        select ae.id, ae.server_timestamp, ae.method, ae.seq
          from public.attendance_events ae
         where ae.employee_id = w.id
           and ae.status = 'accepted'
           and ae.event_type = 'check_in'
           and (
             (ae.server_timestamp >= w.w_from and ae.server_timestamp < w.w_to)
             or (ae.server_timestamp >= w.d_from and ae.server_timestamp < w.d_to
                 and ae.server_timestamp >= coalesce(w.prev_end, w.d_from))
           )
         order by (ae.server_timestamp >= w.w_from and ae.server_timestamp < w.w_to) desc,
                  ae.server_timestamp, ae.seq
         limit 1
      ) ci on true
  )
  select w.id, w.employee_code, w.full_name, w.branch_id, w.branch_name, w.tz,
         w.schedule_id, w.schedule_name, w.start_time, w.end_time, w.crosses_midnight,
         w.tolerance_minutes, w.expected_start,
         w.ci_id, w.ci_ts, w.ci_method,
         lst.event_type, lst.server_timestamp,
         case when lst.event_type = 'check_out' then lst.server_timestamp end,
         case
           when w.ci_id is null then 'not_started'
           when lst.event_type = 'check_out' then 'finished'
           when lst.event_type = 'break_start' then 'on_break'
           else 'working'
         end,
         case when w.ci_id is not null and not w.ci_off and w.expected_start is not null
              then greatest(0, floor(extract(epoch from w.ci_ts - w.expected_start) / 60))::integer
         end,
         coalesce(w.ci_id is not null and not w.ci_off and w.expected_start is not null
                  and w.ci_ts > w.expected_start + make_interval(mins => w.tolerance_minutes), false),
         inc.n,
         coalesce(w.ci_off and w.schedule_id is not null, false)
    from picked w
    left join lateral (
      select ae.event_type, ae.server_timestamp
        from public.attendance_events ae
       where w.ci_id is not null
         and ae.employee_id = w.id
         and ae.status = 'accepted'
         and (ae.server_timestamp, ae.seq) >= (w.ci_ts, w.ci_seq)
         and not exists (
           select 1 from public.attendance_events nx
            where nx.employee_id = w.id
              and nx.status = 'accepted'
              and nx.event_type = 'check_in'
              and (nx.server_timestamp, nx.seq) >  (w.ci_ts, w.ci_seq)
              and (nx.server_timestamp, nx.seq) <= (ae.server_timestamp, ae.seq)
         )
       order by ae.server_timestamp desc, ae.seq desc
       limit 1
    ) lst on true
    left join lateral (
      select count(*)::integer as n
        from public.incidents i
       where i.employee_id = w.id and i.status = 'open'
    ) inc on true
   order by w.full_name;
$function$;

revoke execute on function public.fn_daily_attendance(date, uuid) from public, anon;
grant execute on function public.fn_daily_attendance(date, uuid) to authenticated, service_role;
