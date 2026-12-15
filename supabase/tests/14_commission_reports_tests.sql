-- =====================================================================
-- Caso 49: los reportes marcan los registros hechos en comisión.
-- Cubre: columnas nuevas del reporte diario, `commission_days` del resumen, retardos y
-- demás cálculos intactos, alcance (supervisor / colaborador / otra empresa), comisión
-- cancelada (los registros conservan la marca) y permisos de ejecución.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t14;
create function t14.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t14.v(k text) returns uuid language sql as $$
  select current_setting('t14.' || k)::uuid; $$;
grant usage on schema t14 to authenticated, anon;
grant execute on all functions in schema t14 to authenticated, anon;

insert into auth.users (id, email) values
 ('a1400000-0000-0000-0000-000000000001','admin@a14.mx'),
 ('a1400000-0000-0000-0000-000000000002','sup1@a14.mx'),
 ('a1400000-0000-0000-0000-000000000003','colab1@a14.mx'),
 ('b1400000-0000-0000-0000-000000000001','admin@b14.mx');

select t14.login('a1400000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t14.a', public.fn_create_company('Empresa A14', 'S1', 'America/Mexico_City')::text, false);
reset role;
select t14.login('b1400000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t14.b', public.fn_create_company('Empresa B14', 'SB', 'America/Mexico_City')::text, false);
reset role;

select set_config('t14.s1', (select id::text from public.branches where company_id = t14.v('a')), false);
insert into public.branches (company_id, name, timezone) values (t14.v('a'), 'S2', 'America/Mexico_City');
select set_config('t14.s2', (select id::text from public.branches where company_id = t14.v('a') and name = 'S2'), false);
select set_config('t14.sb', (select id::text from public.branches where company_id = t14.v('b')), false);

update public.profiles set company_id = t14.v('a') where id in
  ('a1400000-0000-0000-0000-000000000002','a1400000-0000-0000-0000-000000000003');
insert into public.user_roles (user_id, company_id, role, branch_id) values
 ('a1400000-0000-0000-0000-000000000002', t14.v('a'), 'supervisor', t14.v('s1')),
 ('a1400000-0000-0000-0000-000000000003', t14.v('a'), 'collaborator', null);

-- E1 (S1, con usuario): trabaja en comisión.  E2 (S1): jornada normal.  E3 (S2): comisión fuera del alcance del supervisor de S1.
insert into public.employees (company_id, branch_id, user_id, employee_code, full_name) values
 (t14.v('a'), t14.v('s1'), 'a1400000-0000-0000-0000-000000000003', 'K-001', 'En comisión'),
 (t14.v('a'), t14.v('s1'), null, 'K-002', 'Jornada normal'),
 (t14.v('a'), t14.v('s2'), null, 'K-003', 'Comisión de S2'),
 (t14.v('b'), t14.v('sb'), null, 'K-004', 'Otra empresa');
select set_config('t14.e1', (select id::text from public.employees where employee_code = 'K-001'), false);
select set_config('t14.e2', (select id::text from public.employees where employee_code = 'K-002'), false);
select set_config('t14.e3', (select id::text from public.employees where employee_code = 'K-003'), false);
select set_config('t14.e4', (select id::text from public.employees where employee_code = 'K-004'), false);

-- Horario matutino 08:00–16:00 (tolerancia 10 min) para E1 y E2
insert into public.schedules (company_id, name, start_time, end_time, days_of_week, tolerance_minutes)
values (t14.v('a'), 'Matutino', '08:00', '16:00', '{1,2,3,4,5,6,7}', 10);
insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
select t14.v('a'), x.e, s.id, current_date - 30
  from (values (t14.v('e1')), (t14.v('e2'))) x(e)
  join public.schedules s on s.name = 'Matutino' and s.company_id = t14.v('a');

select set_config('t14.hoy', ((now() at time zone 'America/Tijuana')::date)::text, false);

-- Comisiones (se crean con las funciones reales): E1 hoy..hoy+1 en Tijuana; E3 hoy..hoy+1 en Tijuana (la crea el admin)
select t14.login('a1400000-0000-0000-0000-000000000001');
set role authenticated;
do $$
begin
  perform set_config('t14.c1', public.fn_create_commission(t14.v('e1'), 'Obra Tijuana', 32.5149, -117.0382, 150,
    'America/Tijuana', current_setting('t14.hoy')::date, current_setting('t14.hoy')::date + 1)::text, false);
  perform set_config('t14.c3', public.fn_create_commission(t14.v('e3'), 'Planta Mexicali', 32.6245, -115.4523, 200,
    'America/Tijuana', current_setting('t14.hoy')::date, current_setting('t14.hoy')::date + 1)::text, false);
end $$;
reset role;

-- Registros (se insertan directo, como en las pruebas 07 y 11: la validación ya está probada en la 48):
--  E1: ayer (hora de Tijuana) entrada 08:00 y salida 16:00 en su sucursal, SIN comisión;
--      hoy entrada 08:30 y salida 16:00 EN COMISIÓN (retardo de 30 min contra su horario).
--  E2: hoy entrada 08:05 y salida 16:00 en su sucursal (jornada normal, sin retardo).
--  E3: hoy entrada y salida en comisión.
insert into public.attendance_events (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method, commission_id)
values
 (t14.v('a'), t14.v('s1'), t14.v('e1'), 'check_in',  ((current_setting('t14.hoy')::date - 1) + time '08:00') at time zone 'America/Tijuana', 'America/Tijuana', 'gps', null),
 (t14.v('a'), t14.v('s1'), t14.v('e1'), 'check_out', ((current_setting('t14.hoy')::date - 1) + time '16:00') at time zone 'America/Tijuana', 'America/Tijuana', 'gps', null),
 (t14.v('a'), t14.v('s1'), t14.v('e1'), 'check_in',  (current_setting('t14.hoy')::date + time '08:30') at time zone 'America/Tijuana', 'America/Tijuana', 'gps', t14.v('c1')),
 (t14.v('a'), t14.v('s1'), t14.v('e1'), 'check_out', (current_setting('t14.hoy')::date + time '16:00') at time zone 'America/Tijuana', 'America/Tijuana', 'gps', t14.v('c1')),
 (t14.v('a'), t14.v('s1'), t14.v('e2'), 'check_in',  (current_setting('t14.hoy')::date + time '08:05') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps', null),
 (t14.v('a'), t14.v('s1'), t14.v('e2'), 'check_out', (current_setting('t14.hoy')::date + time '16:00') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps', null),
 (t14.v('a'), t14.v('s2'), t14.v('e3'), 'check_in',  (current_setting('t14.hoy')::date + time '09:00') at time zone 'America/Tijuana', 'America/Tijuana', 'gps', t14.v('c3')),
 (t14.v('a'), t14.v('s2'), t14.v('e3'), 'check_out', (current_setting('t14.hoy')::date + time '17:00') at time zone 'America/Tijuana', 'America/Tijuana', 'gps', t14.v('c3'));

-- ---------------------------------------------------------------------
-- 49a. El admin ve la marca y el destino; lo normal queda sin marca
-- ---------------------------------------------------------------------
select t14.login('a1400000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare r record; hoy date := current_setting('t14.hoy')::date;
begin
  -- E1 hoy: en comisión, con el destino y el retardo calculado contra su horario
  select * into r from public.fn_attendance_report(hoy - 3, hoy + 1) where employee_id = t14.v('e1') and work_date = hoy;
  assert r.commission_id = t14.v('c1'), 'E1 hoy debía llevar la comisión';
  assert r.commission_destination = 'Obra Tijuana', 'Destino mal: ' || coalesce(r.commission_destination, 'NULL');
  assert r.is_late and r.late_minutes = 30, 'El retardo en comisión cambió: ' || coalesce(r.late_minutes::text, 'NULL');
  assert r.state = 'complete' and r.worked_minutes = 450, 'Horas en comisión mal: ' || coalesce(r.worked_minutes::text, 'NULL');

  -- E1 ayer: jornada normal, sin marca
  select * into r from public.fn_attendance_report(hoy - 3, hoy + 1) where employee_id = t14.v('e1') and work_date = hoy - 1;
  assert r.commission_id is null and r.commission_destination is null, 'Ayer no era comisión';
  assert not r.is_late, 'Ayer no hubo retardo';

  -- E2: sin comisión y sin retardo (08:05 con 10 min de tolerancia)
  select * into r from public.fn_attendance_report(hoy - 3, hoy + 1) where employee_id = t14.v('e2');
  assert r.commission_id is null and r.commission_destination is null and not r.is_late, 'E2 debía ser normal';

  -- E3 (otra sucursal) también aparece para el admin
  select * into r from public.fn_attendance_report(hoy - 3, hoy + 1) where employee_id = t14.v('e3');
  assert r.commission_destination = 'Planta Mexicali', 'E3 sin destino';

  -- Total de filas: E1 x2, E2, E3
  assert (select count(*) from public.fn_attendance_report(hoy - 3, hoy + 1)) = 4, 'Cambió el número de filas del reporte';
  raise notice 'OK 49a reporte diario: marca y destino de la comisión; lo normal sin marca';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 49b. Resumen: días en comisión, sin alterar los demás conteos
-- ---------------------------------------------------------------------
select t14.login('a1400000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare r record; hoy date := current_setting('t14.hoy')::date;
begin
  select * into r from public.fn_attendance_summary(hoy - 3, hoy + 1) where employee_id = t14.v('e1');
  assert r.commission_days = 1, 'E1 debía tener 1 día en comisión: ' || r.commission_days;
  assert r.days_worked = 2 and r.late_count = 1 and r.late_minutes_total = 30, 'Conteos del resumen alterados';
  assert r.worked_minutes = 930, 'Horas del resumen alteradas: ' || r.worked_minutes;

  select * into r from public.fn_attendance_summary(hoy - 3, hoy + 1) where employee_id = t14.v('e2');
  assert r.commission_days = 0 and r.days_worked = 1 and r.late_count = 0, 'E2 sin comisión alterado';

  select * into r from public.fn_attendance_summary(hoy - 3, hoy + 1) where employee_id = t14.v('e3');
  assert r.commission_days = 1, 'E3 debía tener 1 día en comisión';

  -- Si el rango no incluye la comisión, el resumen devuelve 0 (no NULL)
  select * into r from public.fn_attendance_summary(hoy - 3, hoy - 1) where employee_id = t14.v('e1');
  assert r.commission_days = 0, 'Fuera del rango debía ser 0';
  raise notice 'OK 49b resumen: días en comisión; demás conteos intactos';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 49c. Alcance: el supervisor de S1 no ve la comisión de S2; el colaborador solo la suya;
--      otra empresa no ve nada de esta
-- ---------------------------------------------------------------------
select t14.login('a1400000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare hoy date := current_setting('t14.hoy')::date;
begin
  assert (select count(*) from public.fn_attendance_report(hoy - 3, hoy + 1) where employee_id = t14.v('e3')) = 0,
    'El supervisor de S1 ve a un colaborador de S2';
  assert (select commission_destination from public.fn_attendance_report(hoy, hoy)
           where employee_id = t14.v('e1')) = 'Obra Tijuana', 'El supervisor no ve el destino de su equipo';
  assert (select commission_days from public.fn_attendance_summary(hoy - 3, hoy + 1) where employee_id = t14.v('e1')) = 1,
    'El supervisor no ve los días en comisión de su equipo';
  assert (select count(*) from public.fn_attendance_summary(hoy - 3, hoy + 1) where employee_id = t14.v('e3')) = 0,
    'El resumen del supervisor incluye a alguien de S2';
  raise notice 'OK 49c1 supervisor limitado a su sucursal';
end $$;
reset role;

select t14.login('a1400000-0000-0000-0000-000000000003');
set role authenticated;
do $$
declare hoy date := current_setting('t14.hoy')::date;
begin
  assert (select count(*) from public.fn_attendance_report(hoy - 3, hoy + 1)) <= 2, 'El colaborador ve más que lo suyo';
  assert not exists (select 1 from public.fn_attendance_report(hoy - 3, hoy + 1) where employee_id <> t14.v('e1')),
    'El colaborador ve a otras personas';
  raise notice 'OK 49c2 colaborador solo ve lo suyo';
end $$;
reset role;

select t14.login('b1400000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare hoy date := current_setting('t14.hoy')::date;
begin
  assert (select count(*) from public.fn_attendance_report(hoy - 3, hoy + 1)) = 0, 'Otra empresa ve registros ajenos';
  assert not exists (select 1 from public.fn_attendance_summary(hoy - 3, hoy + 1) where employee_id in (t14.v('e1'), t14.v('e2'), t14.v('e3'))),
    'Otra empresa ve el resumen ajeno';
  raise notice 'OK 49c3 aislamiento entre empresas';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 49d. Al cancelar la comisión, los registros ya hechos conservan la marca y el destino
-- ---------------------------------------------------------------------
select t14.login('a1400000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare r record; hoy date := current_setting('t14.hoy')::date;
begin
  perform public.fn_cancel_commission(t14.v('c1'), 'Se canceló el viaje a Tijuana');
  select * into r from public.fn_attendance_report(hoy, hoy) where employee_id = t14.v('e1');
  assert r.commission_id = t14.v('c1') and r.commission_destination = 'Obra Tijuana', 'La cancelación borró la marca';
  assert (select commission_days from public.fn_attendance_summary(hoy - 3, hoy + 1) where employee_id = t14.v('e1')) = 1,
    'La cancelación cambió los días en comisión';
  raise notice 'OK 49d comisión cancelada: los registros conservan la marca';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 49e. Permisos: anon no ejecuta; authenticated sí; rango inválido sigue rechazado
-- ---------------------------------------------------------------------
do $$
begin
  assert not has_function_privilege('anon', 'public.fn_attendance_report(date, date, uuid, uuid)', 'execute'), 'anon ejecuta el reporte';
  assert not has_function_privilege('anon', 'public.fn_attendance_summary(date, date, uuid, uuid)', 'execute'), 'anon ejecuta el resumen';
  assert has_function_privilege('authenticated', 'public.fn_attendance_report(date, date, uuid, uuid)', 'execute'), 'authenticated sin reporte';
  assert has_function_privilege('authenticated', 'public.fn_attendance_summary(date, date, uuid, uuid)', 'execute'), 'authenticated sin resumen';
  raise notice 'OK 49e permisos de ejecución';
end $$;

select t14.login('a1400000-0000-0000-0000-000000000001');
set role authenticated;
do $$
begin
  begin perform * from public.fn_attendance_report(current_date, current_date - 1);
    assert false, 'Rango invertido aceptado'; exception when others then assert sqlstate = '22023', sqlerrm; end;
  begin perform * from public.fn_attendance_report(current_date - 100, current_date);
    assert false, 'Rango de más de 92 días aceptado'; exception when others then assert sqlstate = '22023', sqlerrm; end;
  raise notice 'OK 49f validación de rango intacta';
end $$;
reset role;
