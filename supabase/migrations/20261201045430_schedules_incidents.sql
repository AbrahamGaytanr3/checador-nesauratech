-- =====================================================================
-- Etapa 6A — Horarios, asistencia del día, incidencias y jornadas abiertas.
--
-- 1. Asignaciones de horario sin traslapes (restricción de exclusión) y
--    sin horarios de otra sucursal.
-- 2. Alcance del supervisor en incidencias y asignaciones de horario:
--    antes un supervisor limitado a una sucursal veía las de toda la empresa.
-- 3. fn_resolve_incident: resolver/descartar con nota; quién y cuándo los
--    pone el servidor (ya no hay UPDATE directo sobre incidents).
-- 4. fn_daily_attendance: asistencia de un día por colaborador, con turnos
--    que cruzan medianoche (RN-08) y retardos según tolerancia.
-- 5. fn_detect_open_shifts: incidencias missing_check_out sin duplicados.
-- =====================================================================

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------
-- Alcance por colaborador (usa la sucursal actual del colaborador)
-- ---------------------------------------------------------------------
create or replace function public.app_can_supervise_employee(p_company uuid, p_employee uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.employees e
    where e.id = p_employee
      and e.company_id = p_company
      and public.app_can_supervise_branch(e.company_id, e.branch_id)
  );
$$;

-- ---------------------------------------------------------------------
-- 1. Asignaciones de horario
-- ---------------------------------------------------------------------
alter table public.employee_schedules
  add constraint employee_schedules_no_overlap
  exclude using gist (
    employee_id with =,
    daterange(effective_from, effective_to, '[]') with &&
  );

create or replace function public.tg_employee_schedule_check()
returns trigger language plpgsql set search_path = public as $$
declare
  v_schedule_branch uuid;
  v_schedule_active boolean;
  v_employee_branch uuid;
begin
  select branch_id, active into v_schedule_branch, v_schedule_active
    from public.schedules where id = new.schedule_id;
  select branch_id into v_employee_branch
    from public.employees where id = new.employee_id;

  if v_schedule_branch is not null and v_schedule_branch is distinct from v_employee_branch then
    raise exception 'schedule_other_branch' using errcode = '23514',
      hint = 'El horario pertenece a otra sucursal.';
  end if;
  if not coalesce(v_schedule_active, false)
     and (tg_op = 'INSERT' or new.schedule_id is distinct from old.schedule_id) then
    raise exception 'schedule_inactive' using errcode = '23514',
      hint = 'El horario está desactivado.';
  end if;
  return new;
end $$;

create trigger trg_employee_schedule_check
  before insert or update on public.employee_schedules
  for each row execute function public.tg_employee_schedule_check();

-- ---------------------------------------------------------------------
-- 2. Políticas con alcance del supervisor
-- ---------------------------------------------------------------------
drop policy employee_schedules_select on public.employee_schedules;
create policy employee_schedules_select on public.employee_schedules for select to authenticated
  using (employee_id = public.app_my_employee_id()
         or public.app_can_supervise_employee(company_id, employee_id));

drop policy incidents_select on public.incidents;
create policy incidents_select on public.incidents for select to authenticated
  using (employee_id = public.app_my_employee_id()
         or public.app_can_supervise_employee(company_id, employee_id));

drop policy incidents_update on public.incidents;
revoke update on public.incidents from authenticated;

-- Evita incidencias missing_check_out duplicadas para la misma entrada.
create unique index incidents_missing_check_out_once
  on public.incidents (event_id) where type = 'missing_check_out';
create index incidents_company_status_idx on public.incidents (company_id, status, incident_date desc);
create index attendance_events_employee_time_idx
  on public.attendance_events (employee_id, server_timestamp, seq) where status = 'accepted';

-- ---------------------------------------------------------------------
-- 3. Resolver o descartar una incidencia
-- ---------------------------------------------------------------------
create or replace function public.fn_resolve_incident(
  p_incident_id uuid,
  p_status      public.incident_status,
  p_note        text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_inc public.incidents%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_status is null or p_status not in ('resolved', 'dismissed') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_note is null or length(btrim(p_note)) < 5 then
    raise exception 'note_required' using errcode = '22023',
      hint = 'La nota debe tener al menos 5 caracteres.';
  end if;

  select * into v_inc from public.incidents where id = p_incident_id for update;
  if v_inc.id is null or not public.app_can_supervise_employee(v_inc.company_id, v_inc.employee_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_inc.status <> 'open' then
    raise exception 'already_closed' using errcode = '22023';
  end if;

  update public.incidents
     set status = p_status,
         resolution_note = btrim(p_note),
         resolved_by = auth.uid(),
         resolved_at = now()
   where id = v_inc.id;
end $$;

-- ---------------------------------------------------------------------
-- 4. Asistencia del día (SECURITY INVOKER: respeta RLS de quien consulta)
--
-- Con horario: la jornada del día D es la primera entrada aceptada entre
-- 4 h antes del inicio programado y el fin programado (que cae en D+1 si
-- el turno cruza medianoche). Sin horario: el día local de la sucursal.
-- El estado se toma del último evento aceptado desde esa entrada y antes
-- de la siguiente entrada.
-- ---------------------------------------------------------------------
create or replace function public.fn_daily_attendance(p_date date, p_branch_id uuid default null)
returns table (
  employee_id        uuid,
  employee_code      text,
  full_name          text,
  branch_id          uuid,
  branch_name        text,
  timezone           text,
  schedule_id        uuid,
  schedule_name      text,
  start_time         time,
  end_time           time,
  crosses_midnight   boolean,
  tolerance_minutes  integer,
  expected_start     timestamptz,
  check_in_id        uuid,
  check_in_at        timestamptz,
  check_in_method    public.attendance_method,
  last_event_type    public.attendance_event_type,
  last_event_at      timestamptz,
  check_out_at       timestamptz,
  state              text,
  late_minutes       integer,
  is_late            boolean,
  open_incidents     integer
)
language sql stable set search_path = public as $$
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
             at time zone emp.tz) as expected_end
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
           coalesce(sch.expected_end, ((p_date + 1)::timestamp at time zone sch.tz)) as w_to
      from sch
  )
  select w.id, w.employee_code, w.full_name, w.branch_id, w.branch_name, w.tz,
         w.schedule_id, w.schedule_name, w.start_time, w.end_time, w.crosses_midnight,
         w.tolerance_minutes, w.expected_start,
         ci.id, ci.server_timestamp, ci.method,
         lst.event_type, lst.server_timestamp,
         case when lst.event_type = 'check_out' then lst.server_timestamp end,
         case
           when ci.id is null then 'not_started'
           when lst.event_type = 'check_out' then 'finished'
           when lst.event_type = 'break_start' then 'on_break'
           else 'working'
         end,
         case when ci.id is not null and w.expected_start is not null
              then greatest(0, floor(extract(epoch from ci.server_timestamp - w.expected_start) / 60))::integer
         end,
         coalesce(ci.id is not null and w.expected_start is not null
                  and ci.server_timestamp > w.expected_start + make_interval(mins => w.tolerance_minutes), false),
         inc.n
    from win w
    left join lateral (
      select ae.id, ae.server_timestamp, ae.method, ae.seq
        from public.attendance_events ae
       where ae.employee_id = w.id
         and ae.status = 'accepted'
         and ae.event_type = 'check_in'
         and ae.server_timestamp >= w.w_from
         and ae.server_timestamp <  w.w_to
       order by ae.server_timestamp, ae.seq
       limit 1
    ) ci on true
    left join lateral (
      select ae.event_type, ae.server_timestamp
        from public.attendance_events ae
       where ci.id is not null
         and ae.employee_id = w.id
         and ae.status = 'accepted'
         and (ae.server_timestamp, ae.seq) >= (ci.server_timestamp, ci.seq)
         and not exists (
           select 1 from public.attendance_events nx
            where nx.employee_id = w.id
              and nx.status = 'accepted'
              and nx.event_type = 'check_in'
              and (nx.server_timestamp, nx.seq) >  (ci.server_timestamp, ci.seq)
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
$$;

-- ---------------------------------------------------------------------
-- 5. Jornadas abiertas demasiado tiempo → incidencia missing_check_out
-- Solo la ejecuta el servidor (pg_cron / service_role), no los clientes.
-- ---------------------------------------------------------------------
create or replace function public.fn_detect_open_shifts(p_hours integer default 16)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  if p_hours is null or p_hours not between 1 and 72 then
    raise exception 'invalid_hours' using errcode = '22023';
  end if;

  with last_event as (
    select distinct on (ae.employee_id) ae.employee_id, ae.event_type
      from public.attendance_events ae
      join public.employees e on e.id = ae.employee_id and e.status = 'active'
     where ae.status = 'accepted'
     order by ae.employee_id, ae.server_timestamp desc, ae.seq desc
  ),
  open_check_in as (
    select ci.*
      from last_event le
      cross join lateral (
        select ae.id, ae.company_id, ae.employee_id, ae.server_timestamp, ae.timezone
          from public.attendance_events ae
         where ae.employee_id = le.employee_id
           and ae.status = 'accepted'
           and ae.event_type = 'check_in'
         order by ae.server_timestamp desc, ae.seq desc
         limit 1
      ) ci
     where le.event_type <> 'check_out'
  )
  insert into public.incidents (company_id, employee_id, event_id, incident_date, type, detail)
  select o.company_id, o.employee_id, o.id,
         (o.server_timestamp at time zone o.timezone)::date,
         'missing_check_out',
         'Jornada abierta por más de ' || p_hours || ' h sin salida registrada.'
    from open_check_in o
   where o.server_timestamp < now() - make_interval(hours => p_hours)
  on conflict do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
revoke execute on function
  public.app_can_supervise_employee(uuid, uuid),
  public.tg_employee_schedule_check(),
  public.fn_resolve_incident(uuid, public.incident_status, text),
  public.fn_daily_attendance(date, uuid),
  public.fn_detect_open_shifts(integer)
from public, anon;

grant execute on function
  public.app_can_supervise_employee(uuid, uuid),
  public.fn_resolve_incident(uuid, public.incident_status, text),
  public.fn_daily_attendance(date, uuid)
to authenticated;

revoke execute on function public.fn_detect_open_shifts(integer) from authenticated;
grant execute on function public.fn_detect_open_shifts(integer) to service_role;
