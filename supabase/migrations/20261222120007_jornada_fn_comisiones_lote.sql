-- 007 · Comisiones con varios colaboradores.
-- Diseño: cada colaborador conserva SU PROPIA comisión (así siguen funcionando la geocerca de
-- destino, el traslape por colaborador, el turno especial y el registro de asistencia), y todas las
-- del lote comparten commissions.group_id. Las funciones de grupo repiten la operación sobre cada una
-- reutilizando las funciones existentes, de modo que validaciones y permisos son los mismos.
-- Requiere 002.

------------------------------------------------------------------------------
-- Crear la comisión para varios colaboradores. Devuelve qué se creó y qué falló (traslape, inactivo...).
-- Si no se puede crear ninguna, falla con el detalle.
------------------------------------------------------------------------------
create or replace function public.fn_create_commission_batch(
  p_employee_ids     uuid[],
  p_destination_name text,
  p_dest_lat         numeric,
  p_dest_lng         numeric,
  p_radius_m         integer,
  p_timezone         text,
  p_starts_on        date,
  p_ends_on          date,
  p_notes            text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_group uuid := gen_random_uuid();
  v_emp   uuid;
  v_id    uuid;
  v_ids   uuid[] := '{}';
  v_ok    jsonb := '[]'::jsonb;
  v_fail  jsonb := '[]'::jsonb;
  v_hint  text;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_employee_ids is null or cardinality(p_employee_ids) not between 1 and 100 then
    raise exception 'invalid_employees' using errcode = '22023',
      hint = 'Elige entre 1 y 100 colaboradores.';
  end if;

  for v_emp in select distinct x from unnest(p_employee_ids) as t(x) loop
    begin
      v_id := public.fn_create_commission(
        v_emp, p_destination_name, p_dest_lat, p_dest_lng, p_radius_m, p_timezone, p_starts_on, p_ends_on, p_notes);
      v_ids := v_ids || v_id;
      v_ok := v_ok || jsonb_build_object('employee_id', v_emp, 'commission_id', v_id);
    exception when others then
      get stacked diagnostics v_hint = pg_exception_hint;
      v_fail := v_fail || jsonb_build_object('employee_id', v_emp, 'code', sqlerrm, 'hint', v_hint);
    end;
  end loop;

  if cardinality(v_ids) = 0 then
    raise exception 'no_commission_created' using errcode = '22023', detail = v_fail::text;
  end if;

  update public.commissions set group_id = v_group where id = any (v_ids);

  return jsonb_build_object('group_id', v_group, 'creadas', v_ok, 'fallidas', v_fail);
end $function$;

------------------------------------------------------------------------------
-- Operaciones sobre todo el grupo (solo comisiones activas de la empresa del usuario)
------------------------------------------------------------------------------
create or replace function public.fn_cancel_commission_group(p_group_id uuid, p_reason text)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
  v_n  integer := 0;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  for v_id in
    select c.id from public.commissions c
     where c.group_id = p_group_id and c.status = 'active' and c.company_id = public.app_user_company_id()
     order by c.id
  loop
    perform public.fn_cancel_commission(v_id, p_reason);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;

create or replace function public.fn_update_commission_group_dates(
  p_group_id  uuid,
  p_starts_on date,
  p_ends_on   date,
  p_reason    text)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
  v_n  integer := 0;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  for v_id in
    select c.id from public.commissions c
     where c.group_id = p_group_id and c.status = 'active' and c.company_id = public.app_user_company_id()
     order by c.id
  loop
    perform public.fn_update_commission_dates(v_id, p_starts_on, p_ends_on, p_reason);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;

create or replace function public.fn_set_commission_group_shift(
  p_group_id          uuid,
  p_start_time        time,
  p_end_time          time,
  p_break_minutes     integer,
  p_tolerance_minutes integer,
  p_days              smallint[])
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
  v_n  integer := 0;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  for v_id in
    select c.id from public.commissions c
     where c.group_id = p_group_id and c.status = 'active' and c.company_id = public.app_user_company_id()
     order by c.id
  loop
    perform public.fn_set_commission_shift(v_id, p_start_time, p_end_time, p_break_minutes, p_tolerance_minutes, p_days);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;

create or replace function public.fn_clear_commission_group_shift(p_group_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
  v_n  integer := 0;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  for v_id in
    select c.id from public.commissions c
     where c.group_id = p_group_id and c.status = 'active' and c.company_id = public.app_user_company_id()
       and c.shift is not null
     order by c.id
  loop
    perform public.fn_clear_commission_shift(v_id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;

------------------------------------------------------------------------------
-- Permisos
------------------------------------------------------------------------------
revoke all on function public.fn_create_commission_batch(uuid[], text, numeric, numeric, integer, text, date, date, text) from public, anon;
grant execute on function public.fn_create_commission_batch(uuid[], text, numeric, numeric, integer, text, date, date, text) to authenticated, service_role;

revoke all on function public.fn_cancel_commission_group(uuid, text) from public, anon;
grant execute on function public.fn_cancel_commission_group(uuid, text) to authenticated, service_role;

revoke all on function public.fn_update_commission_group_dates(uuid, date, date, text) from public, anon;
grant execute on function public.fn_update_commission_group_dates(uuid, date, date, text) to authenticated, service_role;

revoke all on function public.fn_set_commission_group_shift(uuid, time, time, integer, integer, smallint[]) from public, anon;
grant execute on function public.fn_set_commission_group_shift(uuid, time, time, integer, integer, smallint[]) to authenticated, service_role;

revoke all on function public.fn_clear_commission_group_shift(uuid) from public, anon;
grant execute on function public.fn_clear_commission_group_shift(uuid) to authenticated, service_role;
