-- =====================================================================
-- Horarios por día de la semana: un colaborador puede tener VARIAS asignaciones vigentes a la
-- vez siempre que sus días de la semana no se crucen (p. ej. L–V con un horario y S–D con otro).
--
-- Antes: EXCLUDE (employee_id, daterange) bloqueaba cualquier segunda asignación vigente.
-- Ahora: un trigger rechaza el traslape solo si coinciden las fechas Y algún día de la semana.
-- Mismo errcode (23P01) que la restricción anterior, así la interfaz conserva su manejo de error.
--
-- Los cálculos (retardos, reportes, incidencias, jornada del día) ya filtran por
-- `isodow = any (days_of_week)`, por lo que no requieren cambios.
-- =====================================================================

alter table public.employee_schedules drop constraint employee_schedules_no_overlap;

-- ¿Hay otra asignación del colaborador con fechas y días que se crucen con la propuesta?
create or replace function public.fn_schedule_assignment_conflict(
  p_employee_id uuid,
  p_schedule_id uuid,
  p_from        date,
  p_to          date,
  p_ignore_id   uuid default null
) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.employee_schedules es
      join public.schedules s_other on s_other.id = es.schedule_id
      join public.schedules s_new   on s_new.id   = p_schedule_id
     where es.employee_id = p_employee_id
       and es.id is distinct from p_ignore_id
       and daterange(es.effective_from, es.effective_to, '[]')
           && daterange(p_from, p_to, '[]')
       and s_other.days_of_week && s_new.days_of_week
  );
$$;
revoke all on function public.fn_schedule_assignment_conflict(uuid, uuid, date, date, uuid) from public;

create or replace function public.tg_employee_schedule_no_overlap()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Serializa las altas del mismo colaborador para que dos asignaciones simultáneas no se crucen.
  perform pg_advisory_xact_lock(hashtextextended(new.employee_id::text, 0));
  if public.fn_schedule_assignment_conflict(
       new.employee_id, new.schedule_id, new.effective_from, new.effective_to, new.id) then
    raise exception 'schedule_assignment_overlap' using errcode = '23P01',
      hint = 'Ya tiene otra asignación de horario en esas fechas y con alguno de esos días de la semana.';
  end if;
  return new;
end $$;

create trigger trg_employee_schedule_no_overlap
  before insert or update of employee_id, schedule_id, effective_from, effective_to
  on public.employee_schedules
  for each row execute function public.tg_employee_schedule_no_overlap();

-- Cambiar los días de un horario ya asignado no debe crear un cruce oculto.
create or replace function public.tg_schedule_days_no_overlap()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.days_of_week is not distinct from old.days_of_week then
    return new;
  end if;
  if exists (
    select 1
      from public.employee_schedules a
      join public.employee_schedules b
        on b.employee_id = a.employee_id and b.id <> a.id
      join public.schedules sb on sb.id = b.schedule_id
     where a.schedule_id = new.id
       and daterange(a.effective_from, a.effective_to, '[]')
           && daterange(b.effective_from, b.effective_to, '[]')
       and sb.days_of_week && new.days_of_week
  ) then
    raise exception 'schedule_assignment_overlap' using errcode = '23P01',
      hint = 'Esos días se cruzarían con otro horario asignado a un colaborador en las mismas fechas.';
  end if;
  return new;
end $$;

create trigger trg_schedule_days_no_overlap
  before update of days_of_week on public.schedules
  for each row execute function public.tg_schedule_days_no_overlap();

revoke all on function public.tg_employee_schedule_no_overlap() from public;
revoke all on function public.tg_schedule_days_no_overlap() from public;
