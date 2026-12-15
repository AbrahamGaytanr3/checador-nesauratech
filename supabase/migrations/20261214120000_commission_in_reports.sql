-- Etapa 11 (segunda parte de la primera entrega): los reportes marcan los registros
-- hechos en comisión.
--  * fn_attendance_report: dos columnas nuevas al final, `commission_id` y
--    `commission_destination`, tomadas de la ENTRADA de la jornada (attendance_events.commission_id).
--    Una jornada cuenta como «en comisión» si su entrada se registró durante una comisión
--    (regla C: durante la comisión toda marcación va contra el destino).
--  * fn_attendance_summary: columna nueva `commission_days` (días con entrada en comisión).
--  * Todo lo demás (retardos, fuera de horario, descansos, días especiales) queda idéntico.
-- Se re-crean con DROP porque cambia el tipo de retorno. El nombre del destino se lee de
-- `commissions` con los permisos de quien consulta (RLS); si no la puede ver, queda vacío.
drop function public.fn_attendance_summary(date, date, uuid, uuid);
drop function public.fn_attendance_report(date, date, uuid, uuid);

create or replace function public.fn_attendance_report(
  p_from        date,
  p_to          date,
  p_branch_id   uuid default null,
  p_employee_id uuid default null
) returns table (
  employee_id      uuid,
  employee_code    text,
  full_name        text,
  branch_id        uuid,
  branch_name      text,
  timezone         text,
  work_date        date,
  check_in_at      timestamptz,
  break_start_at   timestamptz,
  break_end_at     timestamptz,
  check_out_at     timestamptz,
  break_minutes    integer,
  worked_minutes   integer,
  late_minutes     integer,
  is_late          boolean,
  state            text,
  method           public.attendance_method,
  corrections      integer,
  special_day      text,
  special_label    text,
  off_schedule     boolean,
  commission_id    uuid,
  commission_destination text
)
language plpgsql stable set search_path = public as $$
begin
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'Rango de fechas inválido' using errcode = '22023';
  end if;
  if p_to - p_from > 92 then
    raise exception 'El rango máximo es de 92 días' using errcode = '22023';
  end if;

  return query
  with ci as (
    select ae.id, ae.seq, ae.employee_id, ae.branch_id, ae.server_timestamp as ts,
           ae.method, ae.timezone as tz, ae.commission_id,
           lead(ae.server_timestamp) over w as next_ts,
           lead(ae.seq)              over w as next_seq
      from public.attendance_events ae
     where ae.status = 'accepted'
       and ae.event_type = 'check_in'
       and ae.server_timestamp >= (p_from::timestamp at time zone 'UTC') - interval '2 days'
       and ae.server_timestamp <  ((p_to + 1)::timestamp at time zone 'UTC') + interval '3 days'
       and (p_employee_id is null or ae.employee_id = p_employee_id)
    window w as (partition by ae.employee_id order by ae.server_timestamp, ae.seq)
  ),
  sel as (
    select ci.*, (ci.ts at time zone ci.tz)::date as wd
      from ci
     where (ci.ts at time zone ci.tz)::date between p_from and p_to
       and (p_branch_id is null or ci.branch_id = p_branch_id)
  )
  select e.id, e.employee_code, e.full_name, s.branch_id, b.name, s.tz, s.wd,
         s.ts, ev.first_break_start, ev.last_break_end, ev.check_out_at,
         coalesce(br.mins, 0)::integer,
         case when ev.check_out_at is not null
              then greatest(0, floor(extract(epoch from ev.check_out_at - s.ts) / 60)::integer
                               - coalesce(br.mins, 0)::integer)
         end,
         case when sc.expected_start is not null
               and s.ts >= sc.expected_start - interval '4 hours' and s.ts < sc.expected_end
              then greatest(0, floor(extract(epoch from s.ts - sc.expected_start) / 60))::integer
         end,
         coalesce(s.ts >= sc.expected_start - interval '4 hours' and s.ts < sc.expected_end
                  and s.ts > sc.expected_start + make_interval(mins => sc.tolerance_minutes), false),
         case when ev.check_out_at is not null then 'complete' else 'incomplete' end,
         s.method,
         coalesce(ev.corrections, 0)::integer,
         ds.kind, ds.label,
         coalesce(sc.expected_start is not null
                  and not (s.ts >= sc.expected_start - interval '4 hours' and s.ts < sc.expected_end), false),
         s.commission_id, cm.destination_name
    from sel s
    join public.employees e on e.id = s.employee_id
    join public.branches  b on b.id = s.branch_id
    left join public.commissions cm on cm.id = s.commission_id
    left join lateral (
      select sch.tolerance_minutes,
             ((s.wd + sch.start_time) at time zone s.tz) as expected_start,
             ((s.wd + sch.end_time
                 + case when sch.crosses_midnight then interval '1 day' else interval '0' end)
               at time zone s.tz) as expected_end
        from public.employee_schedules es
        join public.schedules sch on sch.id = es.schedule_id
       where es.employee_id = s.employee_id
         and s.wd >= es.effective_from
         and (es.effective_to is null or s.wd <= es.effective_to)
         and sch.active
         and extract(isodow from s.wd)::smallint = any (sch.days_of_week)
       order by es.effective_from desc
       limit 1
    ) sc on true
    left join lateral public.fn_employee_day_info(s.employee_id, s.wd) ds on true
    left join lateral (
      select min(x.server_timestamp) filter (where x.status = 'accepted' and x.event_type = 'break_start') as first_break_start,
             max(x.server_timestamp) filter (where x.status = 'accepted' and x.event_type = 'break_end')   as last_break_end,
             max(x.server_timestamp) filter (where x.status = 'accepted' and x.event_type = 'check_out')   as check_out_at,
             count(*) filter (where x.status = 'voided' or x.method = 'manual')                            as corrections
        from public.attendance_events x
       where x.employee_id = s.employee_id
         and (x.server_timestamp, x.seq) >= (s.ts, s.seq)
         and (s.next_ts is null or (x.server_timestamp, x.seq) < (s.next_ts, s.next_seq))
    ) ev on true
    left join lateral (
      -- Descanso = inicio aceptado hasta el siguiente fin aceptado dentro de la jornada.
      -- Un inicio sin fin no suma minutos.
      select sum(extract(epoch from be.ts - bs.server_timestamp) / 60) as mins
        from public.attendance_events bs
        cross join lateral (
          select x.server_timestamp as ts
            from public.attendance_events x
           where x.employee_id = s.employee_id
             and x.status = 'accepted'
             and x.event_type = 'break_end'
             and (x.server_timestamp, x.seq) > (bs.server_timestamp, bs.seq)
             and (s.next_ts is null or (x.server_timestamp, x.seq) < (s.next_ts, s.next_seq))
           order by x.server_timestamp, x.seq
           limit 1
        ) be
       where bs.employee_id = s.employee_id
         and bs.status = 'accepted'
         and bs.event_type = 'break_start'
         and (bs.server_timestamp, bs.seq) > (s.ts, s.seq)
         and (s.next_ts is null or (bs.server_timestamp, bs.seq) < (s.next_ts, s.next_seq))
    ) br on true
   order by s.wd, e.full_name, s.ts;
end;
$$;


create or replace function public.fn_attendance_summary(
  p_from        date,
  p_to          date,
  p_branch_id   uuid default null,
  p_employee_id uuid default null
) returns table (
  employee_id         uuid,
  employee_code       text,
  full_name           text,
  branch_name         text,
  days_worked         integer,
  late_count          integer,
  late_minutes_total  integer,
  incomplete_count    integer,
  worked_minutes      integer,
  vacation_days       integer,
  paid_leave_days     integer,
  unpaid_leave_days   integer,
  medical_leave_days  integer,
  unjustified_days    integer,
  holiday_days        integer,
  worked_special_days integer,
  commission_days     integer
)
language sql stable set search_path = public as $$
  with r as (select * from public.fn_attendance_report(p_from, p_to, p_branch_id, p_employee_id)),
  s as (
    select r.employee_id,
           count(distinct r.work_date)::integer as days_worked,
           count(*) filter (where r.is_late)::integer as late_count,
           coalesce(sum(r.late_minutes) filter (where r.is_late), 0)::integer as late_minutes_total,
           count(*) filter (where r.state = 'incomplete')::integer as incomplete_count,
           coalesce(sum(r.worked_minutes), 0)::integer as worked_minutes,
           count(distinct r.work_date) filter (where r.commission_id is not null)::integer as commission_days
      from r group by r.employee_id
  ),
  z as (
    select a.employee_id,
           count(*) filter (where a.kind = 'vacation')::integer as vacation_days,
           count(*) filter (where a.kind = 'paid_leave')::integer as paid_leave_days,
           count(*) filter (where a.kind = 'unpaid_leave')::integer as unpaid_leave_days,
           count(*) filter (where a.kind = 'medical_leave')::integer as medical_leave_days,
           count(*) filter (where a.kind = 'unjustified_absence')::integer as unjustified_days,
           count(*) filter (where a.kind = 'holiday')::integer as holiday_days,
           count(*) filter (where a.worked)::integer as worked_special_days
      from public.fn_absence_report(p_from, p_to, p_branch_id, p_employee_id) a
     group by a.employee_id
  )
  select e.id, e.employee_code, e.full_name, b.name,
         coalesce(s.days_worked, 0), coalesce(s.late_count, 0), coalesce(s.late_minutes_total, 0),
         coalesce(s.incomplete_count, 0), coalesce(s.worked_minutes, 0),
         coalesce(z.vacation_days, 0), coalesce(z.paid_leave_days, 0), coalesce(z.unpaid_leave_days, 0),
         coalesce(z.medical_leave_days, 0), coalesce(z.unjustified_days, 0), coalesce(z.holiday_days, 0),
         coalesce(z.worked_special_days, 0), coalesce(s.commission_days, 0)
    from public.employees e
    join public.branches b on b.id = e.branch_id
    left join s on s.employee_id = e.id
    left join z on z.employee_id = e.id
   where (p_branch_id is null or e.branch_id = p_branch_id)
     and (p_employee_id is null or e.id = p_employee_id)
     and (e.status = 'active' or s.employee_id is not null or z.employee_id is not null)
   order by e.full_name;
$$;

revoke all on function public.fn_attendance_report(date, date, uuid, uuid) from public, anon;
revoke all on function public.fn_attendance_summary(date, date, uuid, uuid) from public, anon;
grant execute on function public.fn_attendance_report(date, date, uuid, uuid) to authenticated;
grant execute on function public.fn_attendance_summary(date, date, uuid, uuid) to authenticated;
