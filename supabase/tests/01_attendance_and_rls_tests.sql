-- =====================================================================
-- Pruebas de base de datos: aislamiento multiempresa, permisos, GPS, QR,
-- secuencia de jornada, duplicados, idempotencia, correcciones y auditoría.
-- Ejecutar con: psql -v ON_ERROR_STOP=1 -f 01_attendance_and_rls_tests.sql
-- Cualquier ASSERT fallido detiene la ejecución con error.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

-- Usuarios de prueba
--  a..01 admin A | a..02 supervisor A (solo sucursal A1) | a..03 colaborador A1 | a..04 colaborador A2
--  b..01 admin B | b..03 colaborador B
insert into auth.users (id, email, raw_user_meta_data) values
 ('a0000000-0000-0000-0000-000000000001','admin@empresa-a.mx','{"full_name":"Admin A"}'),
 ('a0000000-0000-0000-0000-000000000002','super@empresa-a.mx','{"full_name":"Supervisor A1"}'),
 ('a0000000-0000-0000-0000-000000000003','emp1@empresa-a.mx','{"full_name":"Colaborador A1"}'),
 ('a0000000-0000-0000-0000-000000000004','emp2@empresa-a.mx','{"full_name":"Colaborador A2"}'),
 ('b0000000-0000-0000-0000-000000000001','admin@empresa-b.mx','{"full_name":"Admin B"}'),
 ('b0000000-0000-0000-0000-000000000003','emp1@empresa-b.mx','{"full_name":"Colaborador B"}');

do $$ begin
  assert (select count(*) from public.profiles) = 6, 'El trigger no creó los 6 perfiles';
  raise notice 'OK 01 perfiles creados automáticamente';
end $$;

-- Funciones de apoyo (temporales)
create schema test_helpers;
create function test_helpers.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function test_helpers.v(k text) returns uuid language sql as $$
  select current_setting('t.' || k)::uuid; $$;
grant usage on schema test_helpers to authenticated, anon;
grant execute on all functions in schema test_helpers to authenticated, anon;

-- ---------------------------------------------------------------------
-- Onboarding: cada admin crea su empresa
-- ---------------------------------------------------------------------
select test_helpers.login('a0000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t.company_a', public.fn_create_company('Empresa A', 'Sucursal A1')::text, false);
reset role;

select test_helpers.login('b0000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t.company_b', public.fn_create_company('Empresa B', 'Sucursal B1')::text, false);
do $$ begin
  begin
    perform public.fn_create_company('Otra empresa');
    assert false, 'Permitió crear una segunda empresa al mismo usuario';
  exception when unique_violation then null; end;
  raise notice 'OK 02 un usuario no puede crear dos empresas';
end $$;
reset role;

select set_config('t.branch_a1', (select id::text from public.branches where company_id = test_helpers.v('company_a')), false);
select set_config('t.branch_b1', (select id::text from public.branches where company_id = test_helpers.v('company_b')), false);

-- ---------------------------------------------------------------------
-- Configuración por el admin A (vía RLS)
-- ---------------------------------------------------------------------
select test_helpers.login('a0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare v_a2 uuid;
begin
  insert into public.branches (company_id, name, registration_method)
  values (test_helpers.v('company_a'), 'Sucursal A2', 'qr') returning id into v_a2;
  perform set_config('t.branch_a2', v_a2::text, false);

  insert into public.geofences (company_id, branch_id, center_lat, center_lng, radius_m)
  values (test_helpers.v('company_a'), test_helpers.v('branch_a1'), 21.019000, -101.257400, 100);

  begin
    insert into public.branches (company_id, name) values (test_helpers.v('company_b'), 'Intrusa');
    assert false, 'Admin A creó una sucursal en la empresa B';
  exception when insufficient_privilege then null; end;

  begin
    update public.companies set registration_method = 'qr' where id = test_helpers.v('company_b');
    assert not found, 'Admin A modificó la empresa B';
  end;
  raise notice 'OK 03 admin A configura su empresa y no puede tocar la empresa B';
end $$;
reset role;

-- Vinculación de cuentas invitadas (lo hace el backend con service_role)
update public.profiles set company_id = test_helpers.v('company_a')
 where id in ('a0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000004');
update public.profiles set company_id = test_helpers.v('company_b') where id = 'b0000000-0000-0000-0000-000000000003';

select test_helpers.login('a0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin
  insert into public.user_roles (user_id, company_id, role, branch_id) values
   ('a0000000-0000-0000-0000-000000000002', test_helpers.v('company_a'), 'supervisor', test_helpers.v('branch_a1')),
   ('a0000000-0000-0000-0000-000000000003', test_helpers.v('company_a'), 'collaborator', null),
   ('a0000000-0000-0000-0000-000000000004', test_helpers.v('company_a'), 'collaborator', null);
  insert into public.employees (company_id, branch_id, user_id, employee_code, full_name) values
   (test_helpers.v('company_a'), test_helpers.v('branch_a1'), 'a0000000-0000-0000-0000-000000000003', 'A-001', 'Colaborador A1'),
   (test_helpers.v('company_a'), test_helpers.v('branch_a2'), 'a0000000-0000-0000-0000-000000000004', 'A-002', 'Colaborador A2');

  -- No puede asignar rol a un usuario de otra empresa (FK compuesta)
  begin
    insert into public.user_roles (user_id, company_id, role)
    values ('b0000000-0000-0000-0000-000000000003', test_helpers.v('company_a'), 'admin');
    assert false, 'Asignó rol a usuario de otra empresa';
  exception when foreign_key_violation then null; end;

  -- No puede crear empleado en sucursal de otra empresa
  begin
    insert into public.employees (company_id, branch_id, employee_code, full_name)
    values (test_helpers.v('company_a'), test_helpers.v('branch_b1'), 'X-1', 'Cruce');
    assert false, 'Empleado con sucursal de otra empresa';
  exception when foreign_key_violation then null; end;

  -- Baja lógica: no se puede borrar
  begin
    delete from public.employees where employee_code = 'A-001';
    assert false, 'Permitió borrar empleado';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 04 roles y colaboradores con integridad entre empresas';
end $$;
reset role;

select test_helpers.login('b0000000-0000-0000-0000-000000000001');
set role authenticated;
insert into public.employees (company_id, branch_id, user_id, employee_code, full_name)
select test_helpers.v('company_b'), test_helpers.v('branch_b1'), 'b0000000-0000-0000-0000-000000000003', 'B-001', 'Colaborador B';
insert into public.user_roles (user_id, company_id, role)
select 'b0000000-0000-0000-0000-000000000003', test_helpers.v('company_b'), 'collaborator';
reset role;

-- ---------------------------------------------------------------------
-- Aislamiento de lectura
-- ---------------------------------------------------------------------
select test_helpers.login('b0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin
  assert (select count(*) from public.companies) = 1, 'Admin B ve más de una empresa';
  assert (select count(*) from public.employees where company_id = test_helpers.v('company_a')) = 0, 'Admin B ve empleados de A';
  assert (select count(*) from public.branches  where company_id = test_helpers.v('company_a')) = 0, 'Admin B ve sucursales de A';
  assert (select count(*) from public.geofences where company_id = test_helpers.v('company_a')) = 0, 'Admin B ve geocercas de A';
  assert (select count(*) from public.audit_logs where company_id = test_helpers.v('company_a')) = 0, 'Admin B ve auditoría de A';
  raise notice 'OK 05 aislamiento multiempresa en lectura';
end $$;
reset role;

select test_helpers.login('a0000000-0000-0000-0000-000000000003');
set role authenticated;
do $$ begin
  assert (select count(*) from public.employees) = 1, 'Colaborador ve a otros colaboradores';
  assert (select count(*) from public.geofences) = 0, 'Colaborador ve geocercas';
  assert (select count(*) from public.audit_logs) = 0, 'Colaborador ve auditoría';
  begin
    insert into public.attendance_events (company_id, branch_id, employee_id, event_type, timezone, method)
    select company_id, branch_id, id, 'check_in', 'America/Mexico_City', 'gps' from public.employees;
    assert false, 'Colaborador insertó evento directo';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set company_id = test_helpers.v('company_b') where id = auth.uid();
    assert false, 'Colaborador cambió su empresa';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 06 colaborador solo ve lo suyo y no puede escribir eventos ni cambiar de empresa';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- Flujo GPS (empresa A, método por defecto: gps)
-- ---------------------------------------------------------------------
select test_helpers.login('a0000000-0000-0000-0000-000000000003');
set role authenticated;
do $$
declare r jsonb; k uuid := gen_random_uuid();
begin
  r := public.fn_register_attendance('check_out', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert r->>'code' = 'invalid_sequence', 'Salida sin entrada: ' || r::text;

  r := public.fn_register_attendance('check_in', gen_random_uuid(), null, null, null);
  assert r->>'code' = 'gps_required', 'Sin GPS: ' || r::text;

  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.019000, -101.257400, 500);
  assert r->>'code' = 'gps_low_accuracy', 'Precisión baja: ' || r::text;

  -- ~1.1 km al norte: fuera
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.029000, -101.257400, 10);
  assert r->>'code' = 'outside_geofence', 'Fuera de geocerca: ' || r::text;

  -- ~111 m: fuera del radio (100) pero dentro de tolerancia (20) => acepta
  r := public.fn_register_attendance('check_in', k, 21.020000, -101.257400, 10);
  assert (r->>'ok')::boolean, 'Dentro de tolerancia debería aceptar: ' || r::text;

  -- Reenvío con la misma llave => idempotente, no duplica
  r := public.fn_register_attendance('check_in', k, 21.020000, -101.257400, 10);
  assert r->>'code' = 'replayed', 'Idempotencia: ' || r::text;
  assert (select count(*) from public.attendance_events) = 1, 'Se duplicó el evento';

  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert r->>'code' = 'duplicate_event', 'Segunda entrada: ' || r::text;

  r := public.fn_register_attendance('break_end', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert r->>'code' = 'invalid_sequence', 'Fin de descanso sin inicio: ' || r::text;

  r := public.fn_register_attendance('break_start', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert (r->>'ok')::boolean, 'Inicio de descanso: ' || r::text;
  r := public.fn_register_attendance('check_out', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert r->>'code' = 'invalid_sequence', 'Salida en descanso: ' || r::text;
  r := public.fn_register_attendance('break_end', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert (r->>'ok')::boolean, 'Fin de descanso: ' || r::text;
  r := public.fn_register_attendance('check_out', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert (r->>'ok')::boolean, 'Salida: ' || r::text;

  r := public.fn_my_attendance_state();
  assert r->>'state' = 'off', 'Estado final: ' || r::text;
  assert (select count(*) from public.attendance_events) = 4, 'Debe haber 4 eventos';
  raise notice 'OK 07 flujo GPS: geocerca, tolerancia, precisión, secuencia, duplicados e idempotencia';
end $$;
reset role;

do $$ begin
  assert (select count(*) from public.attendance_attempts where reason_code = 'outside_geofence') = 1,
    'No se registró el intento fuera de geocerca';
  assert (select count(*) from public.attendance_attempts) = 7, 'Intentos rechazados esperados: 7, hay ' ||
    (select count(*) from public.attendance_attempts);
  raise notice 'OK 08 intentos rechazados quedan registrados sin coordenadas';
end $$;

-- ---------------------------------------------------------------------
-- Flujo QR (sucursal A2 configurada con 'qr')
-- ---------------------------------------------------------------------
-- El colaborador no puede emitir QR
select test_helpers.login('a0000000-0000-0000-0000-000000000004');
set role authenticated;
do $$ begin
  begin
    perform public.fn_issue_qr(test_helpers.v('branch_a2'));
    assert false, 'Colaborador emitió QR';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- El supervisor con alcance A1 no puede emitir QR para A2; el admin sí
select test_helpers.login('a0000000-0000-0000-0000-000000000002');
set role authenticated;
do $$ begin
  begin
    perform public.fn_issue_qr(test_helpers.v('branch_a2'));
    assert false, 'Supervisor A1 emitió QR de A2';
  exception when insufficient_privilege then null; end;
  perform set_config('t.qr_a1', (select token from public.fn_issue_qr(test_helpers.v('branch_a1'))), false);
end $$;
reset role;

select test_helpers.login('a0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare q record;
begin
  select * into q from public.fn_issue_qr(test_helpers.v('branch_a2'));
  perform set_config('t.qr_a2', q.token, false);
  perform set_config('t.qr_a2_id', q.qr_id::text, false);
  assert length(q.token) = 64, 'Token QR inesperado';
  assert not exists (select 1 from public.qr_tokens where encode(token_hash, 'hex') = q.token),
    'El token se guardó en claro';
  select * into q from public.fn_issue_qr(test_helpers.v('branch_a2'));
  perform set_config('t.qr_a2_rev', q.token, false);
  perform public.fn_revoke_qr(q.qr_id);
end $$;
reset role;

-- QR vencido (se fuerza la expiración)
select set_config('t.qr_a2_exp', 'f' || repeat('0', 63), false);
insert into public.qr_tokens (company_id, branch_id, token_hash, created_at, expires_at)
values (test_helpers.v('company_a'), test_helpers.v('branch_a2'), extensions.digest(current_setting('t.qr_a2_exp'), 'sha256'),
        now() - interval '10 minutes', now() - interval '5 minutes');

-- QR de la empresa B
select test_helpers.login('b0000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t.qr_b1', (select token from public.fn_issue_qr(test_helpers.v('branch_b1'))), false);
reset role;

select test_helpers.login('a0000000-0000-0000-0000-000000000004');
set role authenticated;
do $$
declare r jsonb;
begin
  r := public.fn_register_attendance('check_in', gen_random_uuid());
  assert r->>'code' = 'qr_required', 'Sin QR: ' || r::text;
  r := public.fn_register_attendance('check_in', gen_random_uuid(), p_qr_token => repeat('a', 64));
  assert r->>'code' = 'qr_not_found', 'QR inexistente: ' || r::text;
  r := public.fn_register_attendance('check_in', gen_random_uuid(), p_qr_token => current_setting('t.qr_a2_exp'));
  assert r->>'code' = 'qr_expired', 'QR vencido: ' || r::text;
  r := public.fn_register_attendance('check_in', gen_random_uuid(), p_qr_token => current_setting('t.qr_a2_rev'));
  assert r->>'code' = 'qr_revoked', 'QR revocado: ' || r::text;
  r := public.fn_register_attendance('check_in', gen_random_uuid(), p_qr_token => current_setting('t.qr_a1'));
  assert r->>'code' = 'qr_other_branch', 'QR de otra sucursal: ' || r::text;
  r := public.fn_register_attendance('check_in', gen_random_uuid(), p_qr_token => current_setting('t.qr_b1'));
  assert r->>'code' = 'qr_other_branch', 'QR de otra empresa: ' || r::text;
  assert r->>'message' = 'El código no es válido o ya venció. Solicita uno vigente.', 'Mensaje QR genérico';
  r := public.fn_register_attendance('check_in', gen_random_uuid(), p_qr_token => current_setting('t.qr_a2'));
  assert (r->>'ok')::boolean and r->>'method' = 'qr', 'QR válido: ' || r::text;
  -- Reutilizar el mismo QR para otra entrada => secuencia lo impide
  r := public.fn_register_attendance('check_in', gen_random_uuid(), p_qr_token => current_setting('t.qr_a2'));
  assert r->>'code' = 'duplicate_event', 'QR reutilizado: ' || r::text;
  raise notice 'OK 09 flujo QR: vencido, revocado, otra sucursal/empresa, válido y reutilizado';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- Flujo combinado GPS + QR (atómico): se cambia la empresa A a gps_qr
-- ---------------------------------------------------------------------
select test_helpers.login('a0000000-0000-0000-0000-000000000001');
set role authenticated;
update public.companies set registration_method = 'gps_qr' where id = test_helpers.v('company_a');
reset role;

select test_helpers.login('a0000000-0000-0000-0000-000000000003');
set role authenticated;
do $$
declare r jsonb; n int;
begin
  select count(*) into n from public.attendance_events;
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.019, -101.2574, 10);
  assert r->>'code' = 'qr_required', 'GPS ok sin QR: ' || r::text;
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.03, -101.2574, 10, current_setting('t.qr_a1'));
  assert r->>'code' = 'outside_geofence', 'QR ok fuera de geocerca: ' || r::text;
  assert (select count(*) from public.attendance_events) = n, 'Se creó evento con validación parcial';
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.019, -101.2574, 10, current_setting('t.qr_a1'));
  assert (r->>'ok')::boolean and r->>'method' = 'gps_qr', 'GPS+QR válido: ' || r::text;
  raise notice 'OK 10 flujo GPS + QR exige ambas validaciones';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- Supervisión por alcance, correcciones y auditoría
-- ---------------------------------------------------------------------
select test_helpers.login('a0000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare v_ev uuid; v_a2_event uuid;
begin
  assert (select count(*) from public.employees) = 1, 'Supervisor A1 debe ver solo al colaborador de A1';
  assert not exists (select 1 from public.attendance_events where branch_id = test_helpers.v('branch_a2')),
    'Supervisor A1 ve eventos de A2';

  select id into v_ev from public.attendance_events
  where branch_id = test_helpers.v('branch_a1') order by server_timestamp desc limit 1;

  begin
    perform public.fn_correct_attendance('void', 'corto', v_ev);
    assert false, 'Corrección sin motivo suficiente';
  exception when invalid_parameter_value then null; end;

  perform public.fn_correct_attendance('void', 'Registro duplicado por error del colaborador', v_ev);
  assert (select status from public.attendance_events where id = v_ev) = 'voided', 'No se anuló';
  raise notice 'OK 11 supervisor limitado a su sucursal; corrección con motivo';
end $$;
reset role;

-- El supervisor A1 no puede corregir eventos de A2
select set_config('t.ev_a2', (select id::text from public.attendance_events where branch_id = test_helpers.v('branch_a2') limit 1), false);
select test_helpers.login('a0000000-0000-0000-0000-000000000002');
set role authenticated;
do $$ begin
  begin
    perform public.fn_correct_attendance('void', 'Intento fuera de alcance', test_helpers.v('ev_a2'));
    assert false, 'Supervisor corrigió fuera de su alcance';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Admin B no puede corregir eventos de A
select test_helpers.login('b0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin
  begin
    perform public.fn_correct_attendance('void', 'Intento entre empresas', test_helpers.v('ev_a2'));
    assert false, 'Admin B corrigió evento de A';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 12 correcciones bloqueadas fuera de alcance y entre empresas';
end $$;
reset role;

select test_helpers.login('a0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare v_new uuid;
begin
  v_new := public.fn_correct_attendance('add', 'Olvidó registrar salida, confirmado por supervisor',
             p_employee_id => (select id from public.employees where employee_code = 'A-002'),
             p_event_type => 'check_out', p_timestamp => now());
  assert (select method from public.attendance_events where id = v_new) = 'manual', 'Evento manual';
  assert exists (select 1 from public.audit_logs where entity = 'attendance_events' and action = 'manual_insert'
                 and actor_user_id = auth.uid()), 'Falta auditoría del registro manual';
  assert exists (select 1 from public.audit_logs where entity = 'attendance_events' and action = 'update'),
    'Falta auditoría de la anulación';
  assert exists (select 1 from public.audit_logs where entity = 'employees' and action = 'insert'),
    'Falta auditoría de alta de empleado';
  raise notice 'OK 13 registros manuales y auditoría completa';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- Baja lógica: colaborador desactivado no puede registrar
-- ---------------------------------------------------------------------
select test_helpers.login('b0000000-0000-0000-0000-000000000001');
set role authenticated;
update public.employees set status = 'inactive' where employee_code = 'B-001';
reset role;

select test_helpers.login('b0000000-0000-0000-0000-000000000003');
set role authenticated;
do $$
declare r jsonb;
begin
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.0, -101.0, 10);
  assert r->>'code' = 'no_active_employee', 'Inactivo registró: ' || r::text;
  raise notice 'OK 14 colaborador dado de baja no puede registrar';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- Retardo: entrada posterior a inicio + tolerancia genera incidencia
-- ---------------------------------------------------------------------
select test_helpers.login('a0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare v_s uuid; v_local timestamp := now() at time zone 'America/Mexico_City';
begin
  insert into public.schedules (company_id, name, start_time, end_time, tolerance_minutes, days_of_week)
  values (test_helpers.v('company_a'), 'Prueba retardo',
          (v_local - interval '30 minutes')::time, (v_local + interval '7 hours')::time, 10, '{1,2,3,4,5,6,7}')
  returning id into v_s;
  insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
  select test_helpers.v('company_a'), id, v_s, v_local::date - 1 from public.employees where employee_code = 'A-002';
  perform set_config('t.qr_late', (select token from public.fn_issue_qr(test_helpers.v('branch_a2'))), false);
end $$;
reset role;

select test_helpers.login('a0000000-0000-0000-0000-000000000004');
set role authenticated;
do $$
declare r jsonb;
begin
  if (now() at time zone 'America/Mexico_City')::time < time '00:40' then
    raise notice 'SKIP 15 (cerca de medianoche)';
    return;
  end if;
  r := public.fn_register_attendance('check_in', gen_random_uuid(), p_qr_token => current_setting('t.qr_late'));
  assert (r->>'ok')::boolean, 'Entrada para retardo: ' || r::text;
  assert exists (select 1 from public.incidents where type = 'late' and event_id = (r->>'event_id')::uuid),
    'No se generó incidencia de retardo';
  raise notice 'OK 15 retardo genera incidencia visible para el colaborador';
end $$;
reset role;

-- Anónimo no tiene acceso
set role anon;
do $$ begin
  begin
    perform count(*) from public.attendance_events;
    assert false, 'anon leyó eventos';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 16 usuario anónimo sin acceso';
end $$;
reset role;

drop schema test_helpers cascade;
\echo '=== TODAS LAS PRUEBAS DE BASE DE DATOS PASARON ==='
