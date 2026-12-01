-- =====================================================================
-- Casos 25–31: horarios sin traslapes, turno nocturno, jornadas abiertas,
-- alcance del supervisor en incidencias y correcciones (etapa 6A).
-- Usuarios propios (prefijo e) para no depender de otras pruebas.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t5;
create function t5.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t5.v(k text) returns uuid language sql as $$
  select current_setting('t5.' || k)::uuid; $$;
grant usage on schema t5 to authenticated;
grant execute on all functions in schema t5 to authenticated;

-- e..01 admin E | e..02 supervisor solo sucursal E1 | e..03 colaborador E1 | e..04 colaborador E2
insert into auth.users (id, email) values
 ('e0000000-0000-0000-0000-000000000001','admin@empresa-e.mx'),
 ('e0000000-0000-0000-0000-000000000002','super@empresa-e.mx'),
 ('e0000000-0000-0000-0000-000000000003','noche@empresa-e.mx'),
 ('e0000000-0000-0000-0000-000000000004','otra@empresa-e.mx');

select t5.login('e0000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t5.company', public.fn_create_company('Empresa E', 'E1', 'America/Mexico_City')::text, false);
insert into public.branches (company_id, name) values (t5.v('company'), 'E2');
reset role;
select set_config('t5.e1', (select id::text from public.branches where company_id = t5.v('company') and name = 'E1'), false);
select set_config('t5.e2', (select id::text from public.branches where company_id = t5.v('company') and name = 'E2'), false);

update public.profiles set company_id = t5.v('company')
 where id in ('e0000000-0000-0000-0000-000000000002','e0000000-0000-0000-0000-000000000003',
              'e0000000-0000-0000-0000-000000000004');
insert into public.user_roles (company_id, user_id, role, branch_id) values
 (t5.v('company'), 'e0000000-0000-0000-0000-000000000002', 'supervisor', t5.v('e1')),
 (t5.v('company'), 'e0000000-0000-0000-0000-000000000003', 'collaborator', null),
 (t5.v('company'), 'e0000000-0000-0000-0000-000000000004', 'collaborator', null);
insert into public.employees (company_id, branch_id, user_id, employee_code, full_name) values
 (t5.v('company'), t5.v('e1'), 'e0000000-0000-0000-0000-000000000003', 'E-001', 'Nocturno E1'),
 (t5.v('company'), t5.v('e2'), 'e0000000-0000-0000-0000-000000000004', 'E-002', 'Diurno E2');
select set_config('t5.emp1', (select id::text from public.employees where employee_code = 'E-001'), false);
select set_config('t5.emp2', (select id::text from public.employees where employee_code = 'E-002'), false);

-- Horarios creados por el admin (vía RLS)
select t5.login('e0000000-0000-0000-0000-000000000001');
set role authenticated;
insert into public.schedules (company_id, branch_id, name, start_time, end_time, tolerance_minutes, days_of_week)
values (t5.v('company'), null,        'Nocturno', '22:00', '06:00', 10, '{1,2,3,4,5,6,7}'),
       (t5.v('company'), t5.v('e2'),  'Matutino E2', '08:00', '16:00', 10, '{1,2,3,4,5,6,7}');
reset role;
select set_config('t5.night', (select id::text from public.schedules where name = 'Nocturno'), false);
select set_config('t5.day2',  (select id::text from public.schedules where name = 'Matutino E2'), false);

-- 25: sin traslapes por colaborador; contiguos y de otro colaborador sí
select t5.login('e0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin
  assert (select crosses_midnight from public.schedules where id = t5.v('night')), 'No marcó cruce de medianoche';

  insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from, effective_to)
  values (t5.v('company'), t5.v('emp1'), t5.v('night'), current_date - 30, current_date - 11);
  insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from, effective_to)
  values (t5.v('company'), t5.v('emp1'), t5.v('night'), current_date - 10, null);           -- contiguo: OK
  begin
    insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from, effective_to)
    values (t5.v('company'), t5.v('emp1'), t5.v('night'), current_date + 5, current_date + 9);
    assert false, 'Permitió traslape con una vigencia abierta';
  exception when exclusion_violation then null; end;
  begin
    insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from, effective_to)
    values (t5.v('company'), t5.v('emp1'), t5.v('night'), current_date - 11, current_date - 11);
    assert false, 'Permitió traslape en el día límite';
  exception when exclusion_violation then null; end;
  insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
  values (t5.v('company'), t5.v('emp2'), t5.v('day2'), current_date - 30);                 -- otro colaborador: OK
  raise notice 'OK 25 asignaciones de horario sin traslapes por colaborador';
end $$;

-- 26: no se asigna un horario de otra sucursal ni uno desactivado
do $$ begin
  begin
    insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from, effective_to)
    values (t5.v('company'), t5.v('emp1'), t5.v('day2'), current_date - 60, current_date - 50);
    assert false, 'Asignó un horario de otra sucursal';
  exception when check_violation then
    assert sqlerrm = 'schedule_other_branch', sqlerrm;
  end;
  update public.schedules set active = false where id = t5.v('night');
  begin
    insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from, effective_to)
    values (t5.v('company'), t5.v('emp1'), t5.v('night'), current_date - 60, current_date - 50);
    assert false, 'Asignó un horario desactivado';
  exception when check_violation then
    assert sqlerrm = 'schedule_inactive', sqlerrm;
  end;
  update public.schedules set active = true where id = t5.v('night');
  raise notice 'OK 26 sin horarios de otra sucursal ni desactivados';
end $$;
reset role;

-- Eventos de asistencia (escritos aquí como superusuario para fijar horas)
-- Turno nocturno: entrada D 22:20 y salida D+1 06:05 (hora de Ciudad de México), D = hace 3 días.
-- Colaborador E2: entrada hace 17 h sin salida (jornada abierta).
insert into public.attendance_events (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method)
values
 (t5.v('company'), t5.v('e1'), t5.v('emp1'), 'check_in',
   ((current_date - 3) + time '22:20') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps'),
 (t5.v('company'), t5.v('e1'), t5.v('emp1'), 'check_out',
   ((current_date - 2) + time '06:05') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps'),
 (t5.v('company'), t5.v('e2'), t5.v('emp2'), 'check_in',
   now() - interval '17 hours', 'America/Mexico_City', 'qr');

-- 27: turno nocturno 22:00–06:00 se reporta en un solo día, con retardo
select t5.login('e0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare r record;
begin
  select * into r from public.fn_daily_attendance(current_date - 3) where employee_id = t5.v('emp1');
  assert r.schedule_name = 'Nocturno', 'No tomó el horario nocturno';
  assert r.crosses_midnight, 'No indicó cruce de medianoche';
  assert (r.check_in_at at time zone 'America/Mexico_City')::time = '22:20', 'Entrada incorrecta';
  assert (r.check_out_at at time zone 'America/Mexico_City') = (current_date - 2) + time '06:05',
    'La salida del día siguiente no quedó en la misma jornada';
  assert r.state = 'finished', 'Estado ' || r.state;
  assert r.late_minutes = 20 and r.is_late, 'Retardo mal calculado: ' || coalesce(r.late_minutes::text, 'null');

  select * into r from public.fn_daily_attendance(current_date - 2) where employee_id = t5.v('emp1');
  assert r.check_in_id is null and r.state = 'not_started',
    'La salida de las 06:05 apareció como jornada del día siguiente';
  raise notice 'OK 27 turno nocturno 22:00–06:00 (entrada 22:20, salida 06:05 del día siguiente)';
end $$;
reset role;

-- 28: jornadas abiertas > N h generan una sola incidencia missing_check_out
do $$
declare n integer;
begin
  n := public.fn_detect_open_shifts(16);
  assert n = 1, 'Esperaba 1 incidencia nueva, hubo ' || n;
  assert exists (select 1 from public.incidents
                  where employee_id = t5.v('emp2') and type = 'missing_check_out' and status = 'open'),
    'No creó la incidencia de E2';
  assert not exists (select 1 from public.incidents
                      where employee_id = t5.v('emp1') and type = 'missing_check_out'),
    'Marcó el turno nocturno ya cerrado';
  n := public.fn_detect_open_shifts(16);
  assert n = 0, 'Duplicó la incidencia: ' || n;
  n := public.fn_detect_open_shifts(24);
  assert n = 0, 'Con 24 h no debía marcar nada: ' || n;
  raise notice 'OK 28 jornadas abiertas detectadas sin duplicar';
end $$;

-- 29: los clientes no pueden ejecutar la detección
select t5.login('e0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin
  begin
    perform public.fn_detect_open_shifts(16);
    assert false, 'Un usuario ejecutó fn_detect_open_shifts';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 29 fn_detect_open_shifts solo para el servidor';
end $$;
reset role;

-- 30: supervisor de E1 no ve ni resuelve incidencias de E2, ni corrige su asistencia
select t5.login('e0000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare v_inc uuid; v_ev uuid;
begin
  assert not exists (select 1 from public.incidents where employee_id = t5.v('emp2')),
    'El supervisor de E1 ve incidencias de E2';
  assert not exists (select 1 from public.employee_schedules where employee_id = t5.v('emp2')),
    'El supervisor de E1 ve horarios asignados en E2';
  assert not exists (select 1 from public.fn_daily_attendance(current_date) where employee_id = t5.v('emp2')),
    'El supervisor de E1 ve la asistencia de E2';
  reset role;
  select id into v_inc from public.incidents where employee_id = t5.v('emp2') and type = 'missing_check_out';
  select id into v_ev from public.attendance_events where employee_id = t5.v('emp2');
  set role authenticated;
  begin
    perform public.fn_resolve_incident(v_inc, 'resolved', 'Se habló con el colaborador');
    assert false, 'Resolvió fuera de su alcance';
  exception when insufficient_privilege then null; end;
  begin
    perform public.fn_correct_attendance('void', 'Anulación fuera de alcance', v_ev);
    assert false, 'Anuló un evento fuera de su alcance';
  exception when insufficient_privilege then null; end;
  begin
    perform public.fn_correct_attendance('add', 'Salida manual fuera de alcance', null, t5.v('emp2'),
                                         'check_out', now() - interval '1 hour');
    assert false, 'Agregó un registro fuera de su alcance';
  exception when insufficient_privilege then null; end;
  begin
    update public.incidents set status = 'resolved' where id = v_inc;
    assert false, 'Actualizó incidencias directamente';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 30 supervisor limitado a su sucursal en incidencias y correcciones';
end $$;
reset role;

-- 31: admin corrige (motivo y nota mínimos) y todo queda auditado
select t5.login('e0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare v_inc uuid; v_new uuid;
begin
  select id into v_inc from public.incidents where employee_id = t5.v('emp2') and type = 'missing_check_out';
  begin
    perform public.fn_correct_attendance('add', 'corto', null, t5.v('emp2'), 'check_out', now() - interval '1 hour');
    assert false, 'Aceptó un motivo corto';
  exception when invalid_parameter_value then
    assert sqlerrm = 'reason_required', sqlerrm;
  end;
  begin
    perform public.fn_resolve_incident(v_inc, 'resolved', 'ok');
    assert false, 'Aceptó una nota corta';
  exception when invalid_parameter_value then
    assert sqlerrm = 'note_required', sqlerrm;
  end;

  v_new := public.fn_correct_attendance('add', 'Olvidó registrar su salida', null, t5.v('emp2'),
                                        'check_out', now() - interval '9 hours');
  perform public.fn_resolve_incident(v_inc, 'resolved', 'Se agregó la salida manual');

  assert (select status from public.incidents where id = v_inc) = 'resolved', 'No quedó resuelta';
  assert (select resolved_by from public.incidents where id = v_inc) = 'e0000000-0000-0000-0000-000000000001',
    'resolved_by no lo puso el servidor';
  begin
    perform public.fn_resolve_incident(v_inc, 'dismissed', 'Segundo intento');
    assert false, 'Cerró dos veces la misma incidencia';
  exception when invalid_parameter_value then
    assert sqlerrm = 'already_closed', sqlerrm;
  end;
  assert exists (select 1 from public.audit_logs where entity = 'attendance_events'
                  and entity_id = v_new::text and action = 'manual_insert'), 'Sin auditoría del registro manual';
  assert exists (select 1 from public.audit_logs where entity = 'incidents'
                  and entity_id = v_inc::text and action = 'update'), 'Sin auditoría de la resolución';
  assert (select event_type from public.attendance_events
           where employee_id = t5.v('emp2') and status = 'accepted'
           order by server_timestamp desc, seq desc limit 1) = 'check_out',
    'La salida manual no cerró la jornada';
  raise notice 'OK 31 corrección manual, resolución con nota y bitácora';
end $$;
reset role;

drop schema t5 cascade;
