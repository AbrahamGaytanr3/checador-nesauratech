-- =====================================================================
-- Caso 46: el reporte de asistencia (Excel) no marca como retardo una entrada fuera de horario.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t11;
create function t11.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t11.v(k text) returns uuid language sql as $$
  select current_setting('t11.' || k)::uuid; $$;
grant usage on schema t11 to authenticated, anon;
grant execute on all functions in schema t11 to authenticated, anon;

insert into auth.users (id, email) values ('a1100000-0000-0000-0000-000000000001','admin@a11.mx');
select t11.login('a1100000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t11.a', public.fn_create_company('Empresa A11', 'S1', 'America/Mexico_City')::text, false);
reset role;
select set_config('t11.s1', (select id::text from public.branches where company_id = t11.v('a')), false);

insert into public.employees (company_id, branch_id, employee_code, full_name) values
 (t11.v('a'), t11.v('s1'), 'R11-001', 'Fuera de horario'),
 (t11.v('a'), t11.v('s1'), 'R11-002', 'Dentro de horario'),
 (t11.v('a'), t11.v('s1'), 'R11-003', 'Nocturno');
select set_config('t11.f1', (select id::text from public.employees where employee_code = 'R11-001'), false);
select set_config('t11.f2', (select id::text from public.employees where employee_code = 'R11-002'), false);
select set_config('t11.f3', (select id::text from public.employees where employee_code = 'R11-003'), false);

insert into public.schedules (company_id, name, start_time, end_time, days_of_week, tolerance_minutes)
values (t11.v('a'), 'Madrugada', '01:00', '03:00', '{1,2,3,4,5,6,7}', 10),
       (t11.v('a'), 'Matutino', '08:00', '16:00', '{1,2,3,4,5,6,7}', 10);
insert into public.schedules (company_id, name, start_time, end_time, days_of_week, tolerance_minutes)
values (t11.v('a'), 'Nocturno', '22:00', '06:00', '{1,2,3,4,5,6,7}', 10);
insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
select t11.v('a'), x.e, s.id, current_date - 30
  from (values (t11.v('f1'), 'Madrugada'), (t11.v('f2'), 'Matutino'), (t11.v('f3'), 'Nocturno')) x(e, n)
  join public.schedules s on s.name = x.n and s.company_id = t11.v('a');

-- D = ayer (hora de Ciudad de México)
-- F1 (01:00–03:00): entrada 13:54 y descanso 14:03 → fuera de horario
-- F2 (08:00–16:00): entrada 08:25 → dentro de la ventana, con retardo
-- F3 (22:00–06:00): entrada D-1 22:20 y salida D 06:05
insert into public.attendance_events (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method)
values
 (t11.v('a'), t11.v('s1'), t11.v('f1'), 'check_in',    ((current_date - 1) + time '13:54') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps_qr'),
 (t11.v('a'), t11.v('s1'), t11.v('f1'), 'break_start', ((current_date - 1) + time '14:03') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps_qr'),
 (t11.v('a'), t11.v('s1'), t11.v('f2'), 'check_in',    ((current_date - 1) + time '08:25') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps'),
 (t11.v('a'), t11.v('s1'), t11.v('f3'), 'check_in',    ((current_date - 2) + time '22:20') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps'),
 (t11.v('a'), t11.v('s1'), t11.v('f3'), 'check_out',   ((current_date - 1) + time '06:05') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps');

select t11.login('a1100000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare r record;
begin
  select * into r from public.fn_attendance_report(current_date - 3, current_date) where employee_id = t11.v('f1');
  assert r.off_schedule, 'No marcó fuera de horario';
  assert not r.is_late and r.late_minutes is null, 'Fuera de horario no debe ser retardo';

  select * into r from public.fn_attendance_report(current_date - 3, current_date) where employee_id = t11.v('f2');
  assert not r.off_schedule and r.is_late and r.late_minutes = 25, 'Retardo mal calculado';

  select * into r from public.fn_attendance_report(current_date - 3, current_date) where employee_id = t11.v('f3');
  assert not r.off_schedule and r.is_late and r.late_minutes = 20 and r.state = 'complete', 'Nocturno mal reportado';

  -- El resumen solo cuenta los retardos reales (F2 y F3)
  assert (select sum(late_count) from public.fn_attendance_summary(current_date - 3, current_date)) = 2, 'Resumen con retardos de más';
  raise notice 'OK 46 reporte: fuera de horario sin retardo; retardos reales intactos';
end $$;
reset role;
