-- =====================================================================
-- Casos 32–33: faltas como incidencias missing_check_in (etapa 6A).
-- Usuarios propios (prefijo f). D = current_date (UTC); los turnos de D-2 y
-- D-1 ya terminaron a cualquier hora del día; el nocturno de D aún no.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t6;
create function t6.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t6.v(k text) returns uuid language sql as $$
  select current_setting('t6.' || k)::uuid; $$;
grant usage on schema t6 to authenticated;
grant execute on all functions in schema t6 to authenticated;

insert into auth.users (id, email) values
 ('f0000000-0000-0000-0000-000000000001','admin@empresa-f.mx');
select t6.login('f0000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t6.company', public.fn_create_company('Empresa F', 'F1', 'America/Mexico_City')::text, false);
reset role;
select set_config('t6.f1', (select id::text from public.branches where company_id = t6.v('company')), false);

-- A: faltó D-2 y D-1 · B: asistió D-2 y D-1 · N: nocturno desde D (no ha terminado)
-- O: sus días laborales no incluyen D-2, D-1 ni D · X: dado de baja
insert into public.employees (company_id, branch_id, employee_code, full_name, status) values
 (t6.v('company'), t6.v('f1'), 'F-A', 'Falta A', 'active'),
 (t6.v('company'), t6.v('f1'), 'F-B', 'Asiste B', 'active'),
 (t6.v('company'), t6.v('f1'), 'F-N', 'Nocturno N', 'active'),
 (t6.v('company'), t6.v('f1'), 'F-O', 'Descanso O', 'active'),
 (t6.v('company'), t6.v('f1'), 'F-X', 'Baja X', 'inactive');
do $$
declare c text;
begin
  foreach c in array array['A','B','N','O','X'] loop
    perform set_config('t6.' || lower(c), (select id::text from public.employees where employee_code = 'F-' || c), false);
  end loop;
end $$;

insert into public.schedules (company_id, name, start_time, end_time, days_of_week) values
 (t6.v('company'), 'Diurno F', '08:00', '16:00', '{1,2,3,4,5,6,7}'),
 (t6.v('company'), 'Nocturno F', '22:00', '06:00', '{1,2,3,4,5,6,7}'),
 (t6.v('company'), 'Parcial F', '08:00', '16:00',
   (select array_agg(x)::smallint[] from generate_series(1,7) x
     where x not in (extract(isodow from current_date), extract(isodow from current_date - 1),
                     extract(isodow from current_date - 2))));
insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
select t6.v('company'), t6.v(k), (select id from public.schedules where name = s), f
  from (values ('a','Diurno F', current_date - 10), ('b','Diurno F', current_date - 10),
               ('n','Nocturno F', current_date), ('o','Parcial F', current_date - 10),
               ('x','Diurno F', current_date - 10)) v(k, s, f);

insert into public.attendance_events (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method)
select t6.v('company'), t6.v('f1'), t6.v('b'), 'check_in',
       (dd + time '08:05') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps'
  from (values (current_date - 2), (current_date - 1)) v(dd);

-- Esta prueba supone que D-2 y D-1 son laborables. Si caen en festivo oficial (p. ej. al correrla el 26-dic)
-- el sistema, correctamente, no marca falta. Se quitan los festivos solo mientras corre y se restauran al final
-- (los festivos se prueban en 09).
select set_config('t6.fn_festivos', pg_get_functiondef('public.fn_official_holidays(integer)'::regprocedure), false) \g /dev/null
create or replace function public.fn_official_holidays(p_year integer)
returns table (holiday_date date, name text)
language sql immutable set search_path = public as $$
  select null::date, null::text where false; $$;

-- 32: detecta faltas una sola vez, solo con turno terminado y día laboral
do $$
declare n integer;
begin
  n := public.fn_detect_missing_check_ins(2);
  assert (select count(*) from public.incidents where employee_id = t6.v('a')
           and type = 'missing_check_in' and incident_date in (current_date - 2, current_date - 1)) = 2,
    'No registró las 2 faltas de A';
  assert exists (select 1 from public.incidents where employee_id = t6.v('a')
                  and incident_date = current_date - 1 and status = 'open' and detail like '%08:00–16:00%'),
    'Detalle o estado de la falta incorrecto';
  assert not exists (select 1 from public.incidents where employee_id = t6.v('b')
                      and type = 'missing_check_in' and incident_date < current_date),
    'Marcó falta a quien sí registró entrada';
  assert not exists (select 1 from public.incidents where employee_id = t6.v('n') and type = 'missing_check_in'),
    'Marcó falta en un turno nocturno que no ha terminado';
  assert not exists (select 1 from public.incidents where employee_id = t6.v('o') and type = 'missing_check_in'),
    'Marcó falta en día de descanso';
  assert not exists (select 1 from public.incidents where employee_id = t6.v('x') and type = 'missing_check_in'),
    'Marcó falta a un colaborador dado de baja';
  assert not exists (select 1 from public.incidents where employee_id = t6.v('a')
                      and type = 'missing_check_in' and incident_date < current_date - 2),
    'Rellenó días fuera de la ventana';

  n := public.fn_detect_missing_check_ins(2);
  assert n = 0, 'Duplicó faltas: ' || n;

  -- Una falta descartada no se vuelve a crear
  update public.incidents set status = 'dismissed', resolution_note = 'Vacaciones'
   where employee_id = t6.v('a') and incident_date = current_date - 2 and type = 'missing_check_in';
  n := public.fn_detect_missing_check_ins(2);
  assert n = 0, 'Recreó una falta descartada: ' || n;
  raise notice 'OK 32 faltas registradas como incidencias sin duplicar';
end $$;

-- 33: los clientes no pueden ejecutar la detección
select t6.login('f0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin
  begin
    perform public.fn_detect_missing_check_ins(2);
    assert false, 'Un usuario ejecutó fn_detect_missing_check_ins';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 33 fn_detect_missing_check_ins solo para el servidor';
end $$;
reset role;

reset role;
do $$ begin execute current_setting('t6.fn_festivos'); end $$;
do $$ begin
  assert (select count(*) from public.fn_official_holidays(2026)) > 0, 'No se restauraron los festivos oficiales';
end $$;
