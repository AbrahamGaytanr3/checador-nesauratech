-- =====================================================================
-- Casos 34–36: reportes de asistencia (etapa 6B). Dataset calculado a mano:
-- turno diurno con retardo y descanso, jornada incompleta, tolerancia exacta,
-- turno nocturno que cruza medianoche y jornada con corrección (anulación + alta
-- manual). Zona America/Mexico_City (UTC-6, sin horario de verano).
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t7;
create function t7.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t7.v(k text) returns uuid language sql as $$
  select current_setting('t7.' || k)::uuid; $$;
-- Instante local de la sucursal: día (hoy-10+off) a la hora hhmm
create function t7.ts(off int, hhmm text) returns timestamptz language sql as $$
  select ((current_date - 10 + off) + hhmm::time) at time zone 'America/Mexico_City'; $$;
create function t7.d(off int) returns date language sql as $$
  select current_date - 10 + off; $$;
grant usage on schema t7 to authenticated;
grant execute on all functions in schema t7 to authenticated;

-- 71 admin G | 72 supervisor solo G1 | 73 diurno G1 | 74 nocturno G1 | 75 colaborador G2 | 76 admin H
insert into auth.users (id, email) values
 ('77000000-0000-0000-0000-000000000001','admin@empresa-g.mx'),
 ('77000000-0000-0000-0000-000000000002','super@empresa-g.mx'),
 ('77000000-0000-0000-0000-000000000003','diurno@empresa-g.mx'),
 ('77000000-0000-0000-0000-000000000004','noche@empresa-g.mx'),
 ('77000000-0000-0000-0000-000000000005','g2@empresa-g.mx'),
 ('77000000-0000-0000-0000-000000000006','admin@empresa-h.mx');

select t7.login('77000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t7.company', public.fn_create_company('Empresa G', 'G1', 'America/Mexico_City')::text, false);
insert into public.branches (company_id, name) values (t7.v('company'), 'G2');
reset role;
select set_config('t7.g1', (select id::text from public.branches where company_id = t7.v('company') and name = 'G1'), false);
select set_config('t7.g2', (select id::text from public.branches where company_id = t7.v('company') and name = 'G2'), false);

select t7.login('77000000-0000-0000-0000-000000000006');
set role authenticated;
select set_config('t7.companyh', public.fn_create_company('Empresa H', 'H1', 'America/Mexico_City')::text, false);
reset role;

update public.profiles set company_id = t7.v('company')
 where id in ('77000000-0000-0000-0000-000000000002','77000000-0000-0000-0000-000000000003',
              '77000000-0000-0000-0000-000000000004','77000000-0000-0000-0000-000000000005');
insert into public.user_roles (company_id, user_id, role, branch_id) values
 (t7.v('company'), '77000000-0000-0000-0000-000000000002', 'supervisor', t7.v('g1')),
 (t7.v('company'), '77000000-0000-0000-0000-000000000003', 'collaborator', null),
 (t7.v('company'), '77000000-0000-0000-0000-000000000004', 'collaborator', null),
 (t7.v('company'), '77000000-0000-0000-0000-000000000005', 'collaborator', null);
insert into public.employees (company_id, branch_id, user_id, employee_code, full_name) values
 (t7.v('company'), t7.v('g1'), '77000000-0000-0000-0000-000000000003', 'G-001', 'Ana Diurno'),
 (t7.v('company'), t7.v('g1'), '77000000-0000-0000-0000-000000000004', 'G-002', 'Beto Nocturno'),
 (t7.v('company'), t7.v('g2'), '77000000-0000-0000-0000-000000000005', 'G-003', 'Carla G2');
select set_config('t7.a', (select id::text from public.employees where employee_code = 'G-001'), false);
select set_config('t7.n', (select id::text from public.employees where employee_code = 'G-002'), false);
select set_config('t7.c', (select id::text from public.employees where employee_code = 'G-003'), false);

insert into public.schedules (company_id, branch_id, name, start_time, end_time, tolerance_minutes, days_of_week)
values (t7.v('company'), null, 'Diurno G', '08:00', '16:00', 10, '{1,2,3,4,5,6,7}'),
       (t7.v('company'), null, 'Nocturno G', '22:00', '06:00', 10, '{1,2,3,4,5,6,7}');
insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
select t7.v('company'), t7.v('a'), id, current_date - 30 from public.schedules where name = 'Diurno G';
insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
select t7.v('company'), t7.v('n'), id, current_date - 30 from public.schedules where name = 'Nocturno G';

-- Eventos (insertados en orden cronológico para que seq crezca con el tiempo)
create function t7.ev(emp uuid, br uuid, typ public.attendance_event_type, at_ timestamptz) returns uuid
language sql as $$
  insert into public.attendance_events (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method)
  values (t7.v('company'), br, emp, typ, at_, 'America/Mexico_City', 'gps') returning id; $$;

-- Ana, día 0: entrada 08:25 (retardo 25), descanso 12:00–12:30, salida 16:30 → 485 − 30 = 455
select t7.ev(t7.v('a'), t7.v('g1'), 'check_in',    t7.ts(0, '08:25'));
select t7.ev(t7.v('a'), t7.v('g1'), 'break_start', t7.ts(0, '12:00'));
select t7.ev(t7.v('a'), t7.v('g1'), 'break_end',   t7.ts(0, '12:30'));
select t7.ev(t7.v('a'), t7.v('g1'), 'check_out',   t7.ts(0, '16:30'));
-- Ana, día 1: entrada 07:58, sin salida → incompleta
select t7.ev(t7.v('a'), t7.v('g1'), 'check_in',    t7.ts(1, '07:58'));
-- Ana, día 2: entrada 08:10 (justo en la tolerancia: 10 min, no es retardo), salida 16:00 → 470
select t7.ev(t7.v('a'), t7.v('g1'), 'check_in',    t7.ts(2, '08:10'));
select t7.ev(t7.v('a'), t7.v('g1'), 'check_out',   t7.ts(2, '16:00'));
-- Beto, día 0 (nocturno): entrada 22:05, descanso 02:00–02:20 del día 1, salida 06:00 del día 1 → 475 − 20 = 455
select t7.ev(t7.v('n'), t7.v('g1'), 'check_in',    t7.ts(0, '22:05'));
select t7.ev(t7.v('n'), t7.v('g1'), 'break_start', t7.ts(1, '02:00'));
select t7.ev(t7.v('n'), t7.v('g1'), 'break_end',   t7.ts(1, '02:20'));
select t7.ev(t7.v('n'), t7.v('g1'), 'check_out',   t7.ts(1, '06:00'));
-- Beto, día 2: entrada 22:00; salida 05:00 del día 3 ANULADA y reemplazada por alta manual 06:00 → 480
select t7.ev(t7.v('n'), t7.v('g1'), 'check_in',    t7.ts(2, '22:00'));
select set_config('t7.void_ev', t7.ev(t7.v('n'), t7.v('g1'), 'check_out', t7.ts(3, '05:00'))::text, false);
update public.attendance_events
   set status = 'voided', voided_at = now(), void_reason = 'Salida registrada por error'
 where id = t7.v('void_ev');
insert into public.attendance_events (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method, reason)
values (t7.v('company'), t7.v('g1'), t7.v('n'), 'check_out', t7.ts(3, '06:00'), 'America/Mexico_City', 'manual',
        'Corrección: salida real a las 06:00');
-- Carla (G2), día 0: entrada 09:00 sin horario asignado
select t7.ev(t7.v('c'), t7.v('g2'), 'check_in',    t7.ts(0, '09:00'));

-- 34: el reporte cuadra con el dataset calculado a mano (admin)
select t7.login('77000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare r record; n int;
begin
  select count(*) into n from public.fn_attendance_report(t7.d(0), t7.d(3));
  assert n = 6, 'Se esperaban 6 jornadas y hay ' || n;

  select * into r from public.fn_attendance_report(t7.d(0), t7.d(3)) where employee_code = 'G-001' and work_date = t7.d(0);
  assert r.late_minutes = 25 and r.is_late, 'Retardo de Ana día 0: ' || coalesce(r.late_minutes::text, 'null');
  assert r.break_minutes = 30 and r.worked_minutes = 455, 'Horas de Ana día 0: ' || r.worked_minutes;
  assert r.state = 'complete' and r.corrections = 0, 'Estado/correcciones de Ana día 0';

  select * into r from public.fn_attendance_report(t7.d(0), t7.d(3)) where employee_code = 'G-001' and work_date = t7.d(1);
  assert r.state = 'incomplete' and r.worked_minutes is null and r.check_out_at is null, 'Jornada incompleta de Ana';
  assert r.late_minutes = 0 and not r.is_late, 'Entrada anticipada no es retardo';

  select * into r from public.fn_attendance_report(t7.d(0), t7.d(3)) where employee_code = 'G-001' and work_date = t7.d(2);
  assert r.late_minutes = 10 and not r.is_late, 'Tolerancia exacta no es retardo';
  assert r.worked_minutes = 470, 'Horas de Ana día 2: ' || r.worked_minutes;

  -- Turno nocturno: la jornada pertenece al día de la entrada; nada en el día 1
  select * into r from public.fn_attendance_report(t7.d(0), t7.d(3)) where employee_code = 'G-002' and work_date = t7.d(0);
  assert r.state = 'complete' and r.break_minutes = 20 and r.worked_minutes = 455, 'Nocturno día 0: ' || r.worked_minutes;
  assert r.late_minutes = 5 and not r.is_late, 'Retardo nocturno';
  assert not exists (select 1 from public.fn_attendance_report(t7.d(1), t7.d(1)) where employee_code = 'G-002'),
    'El turno nocturno se contó también en el día siguiente';

  -- Corrección: salida anulada + alta manual; la anulada no cuenta como salida
  select * into r from public.fn_attendance_report(t7.d(0), t7.d(3)) where employee_code = 'G-002' and work_date = t7.d(2);
  assert r.corrections = 2, 'Correcciones esperadas 2: ' || r.corrections;
  assert r.worked_minutes = 480 and r.state = 'complete', 'Horas con corrección: ' || r.worked_minutes;
  assert r.check_out_at = t7.ts(3, '06:00'), 'Usó la salida anulada';

  -- Sin horario asignado: no hay retardo
  select * into r from public.fn_attendance_report(t7.d(0), t7.d(3)) where employee_code = 'G-003';
  assert r.late_minutes is null and not r.is_late, 'Sin horario no debe calcular retardo';
  raise notice 'OK 34 reporte diario cuadra con el dataset calculado a mano';
end $$;

-- 35: resumen por periodo
do $$
declare r record;
begin
  select * into r from public.fn_attendance_summary(t7.d(0), t7.d(3)) where employee_code = 'G-001';
  assert r.days_worked = 3 and r.late_count = 1 and r.late_minutes_total = 25
     and r.incomplete_count = 1 and r.worked_minutes = 925, 'Resumen de Ana: ' || row(r.*)::text;
  select * into r from public.fn_attendance_summary(t7.d(0), t7.d(3)) where employee_code = 'G-002';
  assert r.days_worked = 2 and r.late_count = 0 and r.incomplete_count = 0 and r.worked_minutes = 935,
    'Resumen de Beto: ' || row(r.*)::text;
  assert (select count(*) from public.fn_attendance_summary(t7.d(0), t7.d(3), t7.v('g2'))) = 1, 'Filtro por sucursal';
  assert (select count(*) from public.fn_attendance_summary(t7.d(0), t7.d(3), null, t7.v('a'))) = 1, 'Filtro por colaborador';
  begin
    perform * from public.fn_attendance_report(t7.d(0), t7.d(0) + 93);
    assert false, 'Permitió un rango mayor a 92 días';
  exception when invalid_parameter_value then null; end;
  begin
    perform * from public.fn_attendance_report(t7.d(3), t7.d(0));
    assert false, 'Permitió un rango invertido';
  exception when invalid_parameter_value then null; end;
  raise notice 'OK 35 resumen por periodo, filtros y límites de rango';
end $$;

-- 36: alcance por RLS (supervisor de G1, admin de otra empresa, sin sesión)
reset role;
select t7.login('77000000-0000-0000-0000-000000000002');
set role authenticated;
do $$ begin
  assert (select count(*) from public.fn_attendance_report(t7.d(0), t7.d(3))) = 5,
    'El supervisor de G1 debe ver 5 jornadas (sin las de G2)';
  assert not exists (select 1 from public.fn_attendance_report(t7.d(0), t7.d(3)) where employee_code = 'G-003'),
    'El supervisor vio a un colaborador de otra sucursal';
  raise notice 'OK 36a supervisor limitado a su sucursal';
end $$;
reset role;
select t7.login('77000000-0000-0000-0000-000000000006');
set role authenticated;
do $$ begin
  assert (select count(*) from public.fn_attendance_report(t7.d(0), t7.d(3))) = 0, 'Admin de otra empresa ve jornadas ajenas';
  assert (select count(*) from public.fn_attendance_summary(t7.d(0), t7.d(3))) = 0, 'Admin de otra empresa ve resúmenes ajenos';
  raise notice 'OK 36b sin acceso cruzado entre empresas';
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform * from public.fn_attendance_report(t7.d(0), t7.d(3));
    assert false, 'anon ejecutó fn_attendance_report';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 36c anon sin permiso';
end $$;
reset role;
