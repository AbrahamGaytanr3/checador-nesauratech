-- =====================================================================
-- Etapa 11: turno especial de la comisión (opción A confirmada por el dueño el 15-dic-2026).
--
-- El turno especial es un horario normal (`schedules.is_special = true`, oculto en Horarios)
-- que se asigna al colaborador SOLO durante las fechas de la comisión mediante
-- `employee_schedules`. Así reportes, incidencias, ausencias y la pantalla del colaborador
-- lo leen sin cambios. Para no traslaparse, las asignaciones que ya tenía el colaborador en
-- esas fechas se recortan; `commissions.shift` guarda lo necesario para restaurarlas al
-- quitar el turno, cancelar la comisión o cambiar sus fechas.
--
-- Todo se escribe solo vía fn_* (SECURITY DEFINER). Los auxiliares app_commission_shift_*
-- son internos: nadie los ejecuta desde el cliente.
-- =====================================================================

alter table public.schedules add column is_special boolean not null default false;
comment on column public.schedules.is_special is
  'Turno especial de una comisión: lo crea fn_set_commission_shift y no aparece en Horarios.';

alter table public.commissions add column shift jsonb;
comment on column public.commissions.shift is
  'Turno especial aplicado: {schedule_id, assignment_id, created_ids, snapshot, from, from_start}.';

-- ---------------------------------------------------------------------
-- Primer día en que rige el turno especial: desde el inicio de la comisión; si se agrega con la
-- comisión ya en curso, desde hoy (los días pasados conservan el horario que tenían).
-- ---------------------------------------------------------------------
create or replace function public.app_commission_shift_from(p_c public.commissions)
returns date
language sql stable set search_path = public as $$
  select case
    when p_c.shift is null then greatest(p_c.starts_on, (now() at time zone p_c.timezone)::date)
    when coalesce((p_c.shift->>'from_start')::boolean, false) then p_c.starts_on
    else greatest(p_c.starts_on, (p_c.shift->>'from')::date)
  end;
$$;

-- ---------------------------------------------------------------------
-- Quita el turno especial y restaura las asignaciones originales del colaborador.
-- ---------------------------------------------------------------------
create or replace function public.app_commission_shift_revert(p_c public.commissions)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_ids  uuid[];
  v_item jsonb;
begin
  if p_c.shift is null then return; end if;

  v_ids := array[(p_c.shift->>'assignment_id')::uuid]
        || coalesce(array(select jsonb_array_elements_text(p_c.shift->'created_ids')::uuid), '{}');
  delete from public.employee_schedules where employee_id = p_c.employee_id and id = any (v_ids);

  for v_item in select * from jsonb_array_elements(p_c.shift->'snapshot') loop
    update public.employee_schedules
       set schedule_id    = (v_item->>'schedule_id')::uuid,
           effective_from = (v_item->>'effective_from')::date,
           effective_to   = nullif(v_item->>'effective_to', '')::date
     where id = (v_item->>'id')::uuid;
    if not found then
      insert into public.employee_schedules (id, company_id, employee_id, schedule_id, effective_from, effective_to)
      values ((v_item->>'id')::uuid, p_c.company_id, p_c.employee_id, (v_item->>'schedule_id')::uuid,
              (v_item->>'effective_from')::date, nullif(v_item->>'effective_to', '')::date);
    end if;
  end loop;
exception when exclusion_violation then
  -- errcode distinto de 23P01 para no confundirlo con un traslape de comisiones.
  raise exception 'shift_conflict' using errcode = '22023',
    hint = 'Los horarios del colaborador cambiaron durante la comisión y no se pueden restaurar solos. Revisa sus horarios en su ficha.';
end $$;

-- ---------------------------------------------------------------------
-- Asigna el turno especial en [p_from, ends_on] recortando lo que se traslape.
-- Devuelve el JSON que se guarda en commissions.shift.
-- ---------------------------------------------------------------------
create or replace function public.app_commission_shift_apply(p_c public.commissions, p_schedule_id uuid, p_from date)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r          public.employee_schedules%rowtype;
  v_snapshot jsonb := '[]'::jsonb;
  v_created  uuid[] := '{}';
  v_right    boolean;
  v_new      uuid;
  v_assign   uuid;
begin
  for r in
    select * from public.employee_schedules es
     where es.employee_id = p_c.employee_id
       and daterange(es.effective_from, es.effective_to, '[]') && daterange(p_from, p_c.ends_on, '[]')
     order by es.effective_from
       for update
  loop
    v_snapshot := v_snapshot || jsonb_build_array(jsonb_build_object(
      'id', r.id, 'schedule_id', r.schedule_id,
      'effective_from', r.effective_from, 'effective_to', r.effective_to));
    v_right := r.effective_to is null or r.effective_to > p_c.ends_on;

    if v_right and not exists (select 1 from public.schedules s where s.id = r.schedule_id and s.active) then
      raise exception 'original_schedule_inactive' using errcode = '22023',
        hint = 'El horario actual del colaborador está desactivado. Reactívalo o asígnale otro antes de poner un turno especial.';
    end if;

    if r.effective_from < p_from then
      update public.employee_schedules set effective_to = p_from - 1 where id = r.id;
      if v_right then
        insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from, effective_to)
        values (r.company_id, r.employee_id, r.schedule_id, p_c.ends_on + 1, r.effective_to)
        returning id into v_new;
        v_created := v_created || v_new;
      end if;
    elsif v_right then
      update public.employee_schedules set effective_from = p_c.ends_on + 1 where id = r.id;
    else
      delete from public.employee_schedules where id = r.id;
    end if;
  end loop;

  insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from, effective_to)
  values (p_c.company_id, p_c.employee_id, p_schedule_id, p_from, p_c.ends_on)
  returning id into v_assign;

  return jsonb_build_object(
    'schedule_id', p_schedule_id, 'assignment_id', v_assign,
    'created_ids', to_jsonb(v_created), 'snapshot', v_snapshot,
    'from', p_from, 'from_start', p_from = p_c.starts_on);
end $$;

-- Reaplica el turno con las fechas actuales de la comisión (se usa al editar sus fechas).
create or replace function public.app_commission_shift_reapply(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_c    public.commissions%rowtype;
  v_from date;
begin
  select * into v_c from public.commissions where id = p_id for update;
  if v_c.shift is null then return; end if;
  v_from := public.app_commission_shift_from(v_c);
  perform public.app_commission_shift_revert(v_c);
  update public.commissions
     set shift = public.app_commission_shift_apply(v_c, (v_c.shift->>'schedule_id')::uuid, v_from)
   where id = v_c.id;
end $$;

-- ---------------------------------------------------------------------
-- Poner o cambiar el turno especial de una comisión vigente o programada.
-- ---------------------------------------------------------------------
create or replace function public.fn_set_commission_shift(
  p_id                 uuid,
  p_start_time         time,
  p_end_time           time,
  p_break_minutes      integer,
  p_tolerance_minutes  integer,
  p_days               smallint[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_c     public.commissions%rowtype;
  v_emp   public.employees%rowtype;
  v_today date;
  v_from  date;
  v_sched uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;

  select * into v_c from public.commissions where id = p_id for update;
  if v_c.id is null or not public.app_can_supervise_employee(v_c.company_id, v_c.employee_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_c.status = 'cancelled' then
    raise exception 'commission_cancelled' using errcode = '22023',
      hint = 'Una comisión cancelada no se puede editar.';
  end if;
  v_today := (now() at time zone v_c.timezone)::date;
  if v_c.ends_on < v_today then
    raise exception 'commission_finished' using errcode = '22023',
      hint = 'Una comisión terminada no se puede editar.';
  end if;

  if p_start_time is null or p_end_time is null or p_start_time = p_end_time
     or p_break_minutes is null or p_break_minutes not between 0 and 240
     or p_tolerance_minutes is null or p_tolerance_minutes not between 0 and 120
     or p_days is null or cardinality(p_days) = 0 or not (p_days <@ '{1,2,3,4,5,6,7}'::smallint[]) then
    raise exception 'invalid_shift' using errcode = '22023',
      hint = 'Revisa el turno: entrada y salida distintas, descanso de 0 a 240 min, tolerancia de 0 a 120 min y al menos un día.';
  end if;

  select * into v_emp from public.employees where id = v_c.employee_id;
  v_from := public.app_commission_shift_from(v_c);

  if v_c.shift is not null then
    v_sched := (v_c.shift->>'schedule_id')::uuid;
    perform public.app_commission_shift_revert(v_c);
    update public.schedules
       set start_time = p_start_time, end_time = p_end_time, break_minutes = p_break_minutes,
           tolerance_minutes = p_tolerance_minutes, days_of_week = p_days, active = true, updated_at = now()
     where id = v_sched;
  else
    insert into public.schedules
      (company_id, branch_id, name, start_time, end_time, break_minutes, tolerance_minutes, days_of_week, is_special)
    values
      (v_c.company_id, v_emp.branch_id, left('Comisión: ' || v_c.destination_name, 80),
       p_start_time, p_end_time, p_break_minutes, p_tolerance_minutes, p_days, true)
    returning id into v_sched;
  end if;

  update public.commissions set shift = public.app_commission_shift_apply(v_c, v_sched, v_from) where id = v_c.id;
  return v_c.id;
exception when exclusion_violation then
  raise exception 'shift_conflict' using errcode = '22023',
    hint = 'Los horarios del colaborador se traslapan y no se pudo aplicar el turno especial. Revisa sus horarios en su ficha.';
end $$;

-- Quitar el turno especial: el colaborador vuelve a su horario normal.
create or replace function public.fn_clear_commission_shift(p_id uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_c public.commissions%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_c from public.commissions where id = p_id for update;
  if v_c.id is null or not public.app_can_supervise_employee(v_c.company_id, v_c.employee_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_c.status = 'cancelled' then
    raise exception 'commission_cancelled' using errcode = '22023',
      hint = 'Una comisión cancelada no se puede editar.';
  end if;
  if v_c.ends_on < (now() at time zone v_c.timezone)::date then
    raise exception 'commission_finished' using errcode = '22023',
      hint = 'Una comisión terminada no se puede editar.';
  end if;
  if v_c.shift is null then
    raise exception 'no_shift' using errcode = '22023', hint = 'Esta comisión no tiene turno especial.';
  end if;

  perform public.app_commission_shift_revert(v_c);
  update public.schedules set active = false, updated_at = now() where id = (v_c.shift->>'schedule_id')::uuid;
  update public.commissions set shift = null where id = v_c.id;
  return v_c.id;
end $$;

-- ---------------------------------------------------------------------
-- fn_cancel_commission: igual que en la migración 20261212110000, y además quita el turno especial.
-- ---------------------------------------------------------------------
create or replace function public.fn_cancel_commission(p_id uuid, p_reason text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_c public.commissions%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_reason is null or length(btrim(p_reason)) < 10 then
    raise exception 'reason_required' using errcode = '22023',
      hint = 'El motivo debe tener al menos 10 caracteres.';
  end if;

  select * into v_c from public.commissions where id = p_id for update;
  if v_c.id is null or not public.app_can_supervise_employee(v_c.company_id, v_c.employee_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_c.status = 'cancelled' then
    raise exception 'already_cancelled' using errcode = '22023';
  end if;

  if v_c.shift is not null then                                   -- [turno especial]
    perform public.app_commission_shift_revert(v_c);
    update public.schedules set active = false, updated_at = now() where id = (v_c.shift->>'schedule_id')::uuid;
  end if;

  update public.commissions
     set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), cancel_reason = btrim(p_reason),
         shift = null
   where id = v_c.id;
  return v_c.id;
end $$;

-- ---------------------------------------------------------------------
-- fn_update_commission_dates: igual que en 20261215080000, y además reaplica el turno especial
-- con las fechas nuevas.
-- ---------------------------------------------------------------------
create or replace function public.fn_update_commission_dates(
  p_id        uuid,
  p_starts_on date,
  p_ends_on   date,
  p_reason    text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_c     public.commissions%rowtype;
  v_today date;
  v_first date;
  v_last  date;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_reason is null or length(btrim(p_reason)) < 10 then
    raise exception 'reason_required' using errcode = '22023',
      hint = 'El motivo debe tener al menos 10 caracteres.';
  end if;

  select * into v_c from public.commissions where id = p_id for update;
  if v_c.id is null or not public.app_can_supervise_employee(v_c.company_id, v_c.employee_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_c.status = 'cancelled' then
    raise exception 'commission_cancelled' using errcode = '22023',
      hint = 'Una comisión cancelada no se puede editar.';
  end if;

  v_today := (now() at time zone v_c.timezone)::date;
  if v_c.ends_on < v_today then
    raise exception 'commission_finished' using errcode = '22023',
      hint = 'Una comisión terminada no se puede editar.';
  end if;

  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on
     or p_ends_on - p_starts_on > 120 or p_ends_on < v_today
     or (p_starts_on <> v_c.starts_on and p_starts_on < v_today) then
    raise exception 'invalid_dates' using errcode = '22023',
      hint = 'Revisa las fechas (máximo 121 días, sin fechas pasadas ni comisiones terminadas).';
  end if;
  if p_starts_on = v_c.starts_on and p_ends_on = v_c.ends_on then
    raise exception 'no_changes' using errcode = '22023',
      hint = 'Las fechas son las mismas.';
  end if;

  -- Los días con registros hechos en esta comisión deben seguir dentro de ella.
  select min((e.server_timestamp at time zone v_c.timezone)::date),
         max((e.server_timestamp at time zone v_c.timezone)::date)
    into v_first, v_last
    from public.attendance_events e
   where e.commission_id = v_c.id;
  if v_first is not null and (p_starts_on > v_first or p_ends_on < v_last) then
    raise exception 'dates_exclude_events' using errcode = '22023',
      hint = format('Ya hay registros del %s al %s; las fechas deben incluirlos.', v_first, v_last);
  end if;

  update public.commissions
     set starts_on = p_starts_on, ends_on = p_ends_on,
         edited_by = auth.uid(), edited_at = now(), edit_reason = btrim(p_reason)
   where id = v_c.id;

  perform public.app_commission_shift_reapply(v_c.id);            -- [turno especial]
  return v_c.id;
exception when exclusion_violation then
  raise exception 'commission_overlap' using errcode = '23P01',
    hint = 'El colaborador ya tiene una comisión activa que se traslapa con esas fechas.';
end $$;

revoke all on function
  public.app_commission_shift_from(public.commissions),
  public.app_commission_shift_revert(public.commissions),
  public.app_commission_shift_apply(public.commissions, uuid, date),
  public.app_commission_shift_reapply(uuid),
  public.fn_set_commission_shift(uuid, time, time, integer, integer, smallint[]),
  public.fn_clear_commission_shift(uuid)
  from public, anon, authenticated;
grant execute on function
  public.fn_set_commission_shift(uuid, time, time, integer, integer, smallint[]),
  public.fn_clear_commission_shift(uuid)
  to authenticated;
-- Los CREATE OR REPLACE conservan los permisos de fn_cancel_commission y fn_update_commission_dates.
