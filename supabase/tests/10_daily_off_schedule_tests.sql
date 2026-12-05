-- =====================================================================
-- Caso 45: el panel diario muestra las entradas hechas fuera de la ventana del horario.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t10;
create function t10.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t10.v(k text) returns uuid language sql as $$
  select current_setting('t10.' || k)::uuid; $$;
grant usage on schema t10 to authenticated, anon;
grant execute on all functions in schema t10 to authenticated, anon;

insert into auth.users (id, email) values ('a1000000-0000-0000-0000-000000000001','admin@a10.mx');
select t10.login('a1000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t10.a', public.fn_create_company('Empresa A10', 'S1', 'America/Mexico_City')::text, false);
reset role;
select set_config('t10.s1', (select id::text from public.branches where company_id = t10.v('a')), false);

insert into public.employees (company_id, branch_id, employee_code, full_name) values
 (t10.v('a'), t10.v('s1'), 'F-001', 'Fuera de horario'),
 (t10.v('a'), t10.v('s1'), 'F-002', 'Dentro de horario'),
 (t10.v('a'), t10.v('s1'), 'F-003', 'Nocturno');
select set_config('t10.f1', (select id::text from public.employees where employee_code = 'F-001'), false);
select set_config('t10.f2', (select id::text from public.employees where employee_code = 'F-002'), false);
select set_config('t10.f3', (select id::text from public.employees where employee_code = 'F-003'), false);

insert into public.schedules (company_id, name, start_time, end_time, days_of_week, tolerance_minutes)
values (t10.v('a'), 'Madrugada', '01:00', '03:00', '{1,2,3,4,5,6,7}', 10),
       (t10.v('a'), 'Matutino', '08:00', '16:00', '{1,2,3,4,5,6,7}', 10);
insert into public.schedules (company_id, name, start_time, end_time, days_of_week, tolerance_minutes)
values (t10.v('a'), 'Nocturno', '22:00', '06:00', '{1,2,3,4,5,6,7}', 10);
insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
select t10.v('a'), x.e, s.id, current_date - 30
  from (values (t10.v('f1'), 'Madrugada'), (t10.v('f2'), 'Matutino'), (t10.v('f3'), 'Nocturno')) x(e, n)
  join public.schedules s on s.name = x.n and s.company_id = t10.v('a');

-- D = ayer (hora de Ciudad de México)
-- F1 (01:00–03:00): entrada 13:54 y descanso 14:03 → fuera de horario
-- F2 (08:00–16:00): entrada 08:25 → dentro de la ventana, con retardo
-- F3 (22:00–06:00): entrada D-1 22:20 y salida D 06:05
insert into public.attendance_events (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method)
values
 (t10.v('a'), t10.v('s1'), t10.v('f1'), 'check_in',    ((current_date - 1) + time '13:54') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps_qr'),
 (t10.v('a'), t10.v('s1'), t10.v('f1'), 'break_start', ((current_date - 1) + time '14:03') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps_qr'),
 (t10.v('a'), t10.v('s1'), t10.v('f2'), 'check_in',    ((current_date - 1) + time '08:25') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps'),
 (t10.v('a'), t10.v('s1'), t10.v('f3'), 'check_in',    ((current_date - 2) + time '22:20') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps'),
 (t10.v('a'), t10.v('s1'), t10.v('f3'), 'check_out',   ((current_date - 1) + time '06:05') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps');

select t10.login('a1000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare r record;
begin
  select * into r from public.fn_daily_attendance(current_date - 1) where employee_id = t10.v('f1');
  assert r.check_in_id is not null, 'La entrada fuera de horario no apareció';
  assert r.off_schedule, 'No la marcó como fuera de horario';
  assert not r.is_late and r.late_minutes is null, 'Una entrada fuera de horario no debe generar retardo';
  assert r.state = 'on_break', 'Estado ' || r.state;

  select * into r from public.fn_daily_attendance(current_date - 1) where employee_id = t10.v('f2');
  assert r.check_in_id is not null and not r.off_schedule, 'La entrada dentro del horario se marcó como fuera';
  assert r.is_late and r.late_minutes = 25, 'Retardo mal calculado: ' || coalesce(r.late_minutes::text, 'null');

  -- Turno nocturno: la salida de las 06:05 y la entrada de la noche anterior no se duplican al día siguiente
  select * into r from public.fn_daily_attendance(current_date - 2) where employee_id = t10.v('f3');
  assert r.check_in_id is not null and not r.off_schedule and r.state = 'finished', 'Nocturno mal reportado el día de entrada';
  select * into r from public.fn_daily_attendance(current_date - 1) where employee_id = t10.v('f3');
  assert r.check_in_id is null and r.state = 'not_started', 'El nocturno apareció otra vez el día siguiente';
  raise notice 'OK 45 entradas fuera de horario visibles, sin retardo y sin duplicar el turno nocturno';
end $$;
reset role;
