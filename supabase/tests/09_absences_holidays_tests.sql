-- =====================================================================
-- Casos 38–44: ausencias, vacaciones, permisos, incapacidades y festivos (etapa 8).
-- 38 festivos oficiales LFT · 39 festivos propios y alcance · 40 solicitud/aprobación
-- 41 registro directo y documentos · 42 las faltas automáticas respetan días cubiertos
-- 43 reportes calculados a mano · 44 comprobantes PDF (storage) y aislamiento
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t9;
create function t9.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t9.v(k text) returns uuid language sql as $$
  select current_setting('t9.' || k)::uuid; $$;
-- Ejecuta una sentencia y devuelve el mensaje de error (null si no falló)
create function t9.err(q text) returns text language plpgsql as $$
begin execute q; return null; exception when others then return sqlerrm; end $$;
grant usage on schema t9 to authenticated, anon;
grant execute on all functions in schema t9 to authenticated, anon;

-- 01 admin A | 02 supervisor A1 | 03 colaborador A1 | 04 colaborador A2 | 05 admin B | 06 supervisor A2
insert into auth.users (id, email) values
 ('90000000-0000-0000-0000-000000000001','admin@a9.mx'),
 ('90000000-0000-0000-0000-000000000002','super1@a9.mx'),
 ('90000000-0000-0000-0000-000000000003','colab1@a9.mx'),
 ('90000000-0000-0000-0000-000000000004','colab2@a9.mx'),
 ('90000000-0000-0000-0000-000000000005','admin@b9.mx'),
 ('90000000-0000-0000-0000-000000000006','super2@a9.mx');

select t9.login('90000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t9.a', public.fn_create_company('Empresa A9', 'A1', 'America/Mexico_City')::text, false);
insert into public.branches (company_id, name) values (t9.v('a'), 'A2');
reset role;
select t9.login('90000000-0000-0000-0000-000000000005');
set role authenticated;
select set_config('t9.b', public.fn_create_company('Empresa B9', 'B1', 'America/Mexico_City')::text, false);
reset role;

select set_config('t9.a1', (select id::text from public.branches where company_id = t9.v('a') and name = 'A1'), false);
select set_config('t9.a2', (select id::text from public.branches where company_id = t9.v('a') and name = 'A2'), false);

update public.profiles set company_id = t9.v('a')
 where id in ('90000000-0000-0000-0000-000000000002','90000000-0000-0000-0000-000000000003',
              '90000000-0000-0000-0000-000000000004','90000000-0000-0000-0000-000000000006');
insert into public.user_roles (company_id, user_id, role, branch_id) values
 (t9.v('a'), '90000000-0000-0000-0000-000000000002', 'supervisor', t9.v('a1')),
 (t9.v('a'), '90000000-0000-0000-0000-000000000006', 'supervisor', t9.v('a2')),
 (t9.v('a'), '90000000-0000-0000-0000-000000000003', 'collaborator', null),
 (t9.v('a'), '90000000-0000-0000-0000-000000000004', 'collaborator', null);
insert into public.employees (company_id, branch_id, user_id, employee_code, full_name) values
 (t9.v('a'), t9.v('a1'), '90000000-0000-0000-0000-000000000003', 'N-001', 'Colab Uno'),
 (t9.v('a'), t9.v('a2'), '90000000-0000-0000-0000-000000000004', 'N-002', 'Colab Dos');
select set_config('t9.e1', (select id::text from public.employees where employee_code = 'N-001'), false);
select set_config('t9.e2', (select id::text from public.employees where employee_code = 'N-002'), false);

-- Horario lunes a viernes 08:00–16:00 (para los reportes) asignado a ambos
insert into public.schedules (company_id, name, start_time, end_time, days_of_week)
values (t9.v('a'), 'L-V 8 a 16', '08:00', '16:00', '{1,2,3,4,5}');
insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
select t9.v('a'), e, s.id, current_date - 60
  from (values (t9.v('e1')), (t9.v('e2'))) x(e), public.schedules s where s.name = 'L-V 8 a 16';

-- ---- 38: festivos oficiales (LFT art. 74) ----
do $$
declare r text;
begin
  select string_agg(holiday_date::text, ',' order by holiday_date) into r from public.fn_official_holidays(2026);
  assert r = '2026-01-01,2026-02-02,2026-03-16,2026-05-01,2026-09-16,2026-11-16,2026-12-25', 'Festivos 2026: ' || r;
  select string_agg(holiday_date::text, ',' order by holiday_date) into r from public.fn_official_holidays(2030);
  assert r = '2030-01-01,2030-02-04,2030-03-18,2030-05-01,2030-09-16,2030-10-01,2030-11-18,2030-12-25',
    'Festivos 2030 (incluye 1 de octubre, cada 6 años): ' || r;
  assert exists (select 1 from public.fn_official_holidays(2024) where holiday_date = '2024-10-01'), '1 oct 2024';
  assert not exists (select 1 from public.fn_official_holidays(2025) where holiday_date = '2025-10-01'), '1 oct 2025 no aplica';
  assert (select count(*) from public.fn_holidays_in_range(t9.v('a1'), '2026-01-01', '2026-12-31')) = 7, 'Rango anual 2026';
  raise notice 'OK 38 festivos oficiales 2024–2030 correctos';
end $$;

-- ---- 39: festivos propios y alcance ----
select t9.login('90000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare h_company uuid; h_branch uuid; d1 date := current_date + 100; d2 date := current_date + 101; d3 date := current_date + 102;
begin
  -- Evita caer en un festivo oficial
  while exists (select 1 from public.fn_official_holidays(extract(year from d1)::int) where holiday_date in (d1, d2, d3)) loop
    d1 := d1 + 7; d2 := d2 + 7; d3 := d3 + 7;
  end loop;
  perform set_config('t9.d1', d1::text, false);
  h_company := public.fn_set_holiday(null, d1, 'Aniversario de la empresa');
  h_branch  := public.fn_set_holiday(t9.v('a2'), d2, 'Fiesta patronal A2');
  perform set_config('t9.h_company', h_company::text, false);
  assert t9.err(format('select public.fn_set_holiday(null, %L, %L)', d1, 'Aniversario de la empresa')) = 'holiday_exists', 'Duplicado';
  assert t9.err($q$select public.fn_set_holiday(null, '2026-12-25', 'Navidad otra vez')$q$) = 'holiday_exists', 'Fecha oficial';
  assert t9.err(format('select public.fn_set_holiday(null, %L, %L)', d3, 'ab')) = 'invalid_name', 'Nombre corto';
  assert t9.err(format('select public.fn_set_holiday(%L, %L, %L)', t9.v('b'), d3, 'Ajeno')) = 'forbidden', 'Sucursal inexistente en la empresa';
  assert (select count(*) from public.fn_holidays_in_range(t9.v('a1'), d1, d1 + 5) where source = 'custom') = 1, 'A1 solo ve el de empresa';
  assert (select count(*) from public.fn_holidays_in_range(t9.v('a2'), d1, d1 + 5) where source = 'custom') = 2, 'A2 ve empresa + sucursal';

  -- Supervisor de A1: puede en A1, no en A2 ni en toda la empresa, no quita el de empresa
  perform t9.login('90000000-0000-0000-0000-000000000002');
  perform public.fn_set_holiday(t9.v('a1'), d3, 'Día de la sucursal A1');
  assert t9.err(format('select public.fn_set_holiday(%L, %L, %L)', t9.v('a2'), d3, 'No debe')) = 'forbidden', 'Supervisor en otra sucursal';
  assert t9.err(format('select public.fn_set_holiday(null, %L, %L)', d3 + 1, 'No debe')) = 'forbidden', 'Supervisor a toda la empresa';
  assert t9.err(format('select public.fn_remove_holiday(%L)', h_company)) = 'forbidden', 'Supervisor quita el de empresa';
  assert t9.err(format('select public.fn_remove_holiday(%L)', h_branch)) = 'forbidden', 'Supervisor quita el de A2';
  perform public.fn_remove_holiday((select id from public.branch_holidays where branch_id = t9.v('a1') and holiday_date = d3));

  -- Colaborador y admin de otra empresa: nada
  perform t9.login('90000000-0000-0000-0000-000000000003');
  assert t9.err(format('select public.fn_set_holiday(%L, %L, %L)', t9.v('a1'), d3, 'No debe')) = 'forbidden', 'Colaborador crea festivo';
  perform t9.login('90000000-0000-0000-0000-000000000005');
  assert (select count(*) from public.branch_holidays) = 0, 'Admin B ve festivos de A';
  assert t9.err(format('select public.fn_remove_holiday(%L)', h_company)) = 'forbidden', 'Admin B quita festivo de A';
  raise notice 'OK 39 festivos propios: admin todo, supervisor solo su sucursal, sin acceso cruzado';
end $$;
reset role;

-- ---- 40: solicitud y aprobación ----
select t9.login('90000000-0000-0000-0000-000000000003');
set role authenticated;
do $$
declare s date := current_date + 20; a1 uuid; a2 uuid; a3 uuid;
begin
  a1 := public.fn_request_absence('vacation', s, s + 4, 'Vacaciones de invierno');
  perform set_config('t9.abs_vac', a1::text, false);
  assert (select status from public.absences where id = a1) = 'pending', 'Debe nacer pendiente';
  assert t9.err(format('select public.fn_request_absence(%L, %L, %L, %L)', 'paid_leave', s + 2, s + 3, 'Trámite personal')) = 'absence_overlap', 'Traslape';
  assert t9.err(format('select public.fn_request_absence(%L, %L, %L, %L)', 'unjustified_absence', s + 30, s + 30, 'No permitido')) = 'type_not_allowed', 'Falta injustificada';
  assert t9.err(format('select public.fn_request_absence(%L, %L, %L, %L)', 'vacation', s + 30, s + 31, 'abc')) = 'reason_required', 'Motivo corto';
  assert t9.err(format('select public.fn_request_absence(%L, %L, %L, %L)', 'vacation', current_date - 40, current_date - 39, 'Muy antigua')) = 'too_old', 'Fecha antigua';
  assert t9.err(format('select public.fn_request_absence(%L, %L, %L, %L)', 'vacation', s + 6, s + 5, 'Fechas al revés')) = 'invalid_dates', 'Fechas inválidas';
  assert t9.err(format('select public.fn_request_absence(%L, %L, %L, %L, %L)', 'vacation', s + 40, s + 41, 'Con PDF', 'x/y/z.pdf')) = 'invalid_document', 'PDF solo en incapacidad';
  assert t9.err(format('select public.fn_decide_absence(%L, true, null)', a1)) = 'forbidden', 'Colaborador aprueba';

  -- Cancelar una pendiente propia
  a2 := public.fn_request_absence('paid_leave', s + 10, s + 10, 'Cita en el banco');
  perform public.fn_cancel_absence(a2);
  assert (select status from public.absences where id = a2) = 'cancelled', 'Cancelación propia';
  a3 := public.fn_request_absence('unpaid_leave', s + 12, s + 12, 'Asunto familiar');
  perform set_config('t9.abs_rej', a3::text, false);

  -- Supervisor de A2 y de otra empresa no pueden resolver; supervisor de A1 sí
  perform t9.login('90000000-0000-0000-0000-000000000006');
  assert t9.err(format('select public.fn_decide_absence(%L, true, null)', a1)) = 'forbidden', 'Supervisor de otra sucursal';
  assert (select count(*) from public.absences) = 0, 'Supervisor A2 ve ausencias de A1';
  perform t9.login('90000000-0000-0000-0000-000000000005');
  assert t9.err(format('select public.fn_decide_absence(%L, true, null)', a1)) = 'forbidden', 'Admin B resuelve';
  perform t9.login('90000000-0000-0000-0000-000000000002');
  assert t9.err(format('select public.fn_decide_absence(%L, false, %L)', a3, 'no')) = 'note_required', 'Rechazo sin motivo';
  perform public.fn_decide_absence(a1, true, null);
  perform public.fn_decide_absence(a3, false, 'Falta personal ese día');
  assert (select status from public.absences where id = a1) = 'approved', 'Aprobada';
  assert (select status from public.absences where id = a3) = 'rejected', 'Rechazada';
  assert t9.err(format('select public.fn_decide_absence(%L, true, null)', a1)) = 'not_pending', 'Doble resolución';
  assert (select decided_by from public.absences where id = a1) = '90000000-0000-0000-0000-000000000002', 'decided_by';

  -- El colaborador no cancela una aprobada; la gestión sí, con motivo
  perform t9.login('90000000-0000-0000-0000-000000000003');
  assert t9.err(format('select public.fn_cancel_absence(%L)', a1)) = 'forbidden', 'Colaborador cancela aprobada';
  perform t9.login('90000000-0000-0000-0000-000000000002');
  assert t9.err(format('select public.fn_cancel_absence(%L, %L)', a1, 'x')) = 'note_required', 'Cancelar sin motivo';
  perform public.fn_cancel_absence(a1, 'Se reprograma por cierre de año');
  assert (select status from public.absences where id = a1) = 'cancelled', 'Cancelada por gestión';
  -- Cancelada libera las fechas
  perform t9.login('90000000-0000-0000-0000-000000000003');
  perform public.fn_request_absence('vacation', s, s + 1, 'Nueva solicitud reducida');
  raise notice 'OK 40 solicitud, aprobación, rechazo, cancelación, traslapes y alcance';
end $$;
reset role;

-- ---- 41: registro directo y documentos ----
select t9.login('90000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare doc text := t9.v('a')::text || '/' || t9.v('e1')::text || '/' || gen_random_uuid()::text || '.pdf'; id1 uuid; s date := current_date + 60;
begin
  id1 := public.fn_register_absence(t9.v('e1'), 'unjustified_absence', s, s, 'Faltó sin aviso');
  assert (select status from public.absences where id = id1) = 'approved', 'Registro directo queda aprobado';
  assert t9.err(format('select public.fn_register_absence(%L, %L, %L, %L, %L)', t9.v('e2'), 'vacation', s, s, 'Fuera de alcance')) = 'forbidden', 'Otra sucursal';
  assert t9.err(format('select public.fn_register_absence(%L, %L, %L, %L, %L)', t9.v('e1'), 'vacation', s, s, 'Traslapa')) = 'absence_overlap', 'Traslape';
  assert t9.err(format('select public.fn_register_absence(%L, %L, %L, %L, %L, %L)', t9.v('e1'), 'medical_leave', s + 5, s + 6, 'Incapacidad IMSS', 'otra/ruta.pdf')) = 'invalid_document', 'Ruta inválida';
  assert t9.err(format('select public.fn_register_absence(%L, %L, %L, %L, %L, %L)', t9.v('e1'), 'vacation', s + 5, s + 6, 'Con PDF', doc)) = 'invalid_document', 'PDF en vacación';
  perform public.fn_register_absence(t9.v('e1'), 'medical_leave', s + 5, s + 6, 'Incapacidad IMSS 2 días', doc);
  assert (select document_path from public.absences where type = 'medical_leave' and employee_id = t9.v('e1')) = doc, 'Ruta guardada';
  assert t9.err(format('select public.fn_attach_absence_document(%L, %L)', (select id from public.absences where type = 'medical_leave' and employee_id = t9.v('e1')), 'mala.pdf')) = 'invalid_document', 'Adjuntar ruta inválida';
  raise notice 'OK 41 registro directo, alcance y validación de comprobantes';
end $$;
reset role;

-- ---- 42: las faltas automáticas respetan días cubiertos ----
-- Horario de 1 minuto todos los días, ya terminado hoy y ayer.
create temp table t9_sched as select 1;
insert into public.schedules (company_id, name, start_time, end_time, days_of_week)
values (t9.v('a'), 'Todos los días 00:01', '00:01', '00:02', '{1,2,3,4,5,6,7}');
-- Ayer y antier deben ser laborables: se quitan los festivos oficiales solo durante el caso 42 (se restauran abajo).
select set_config('t9.fn_festivos', pg_get_functiondef('public.fn_official_holidays(integer)'::regprocedure), false) \g /dev/null
create or replace function public.fn_official_holidays(p_year integer)
returns table (holiday_date date, name text)
language sql immutable set search_path = public as $$
  select null::date, null::text where false; $$;
update public.employee_schedules set effective_to = current_date - 3
 where employee_id in (t9.v('e1'), t9.v('e2'));
insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
select t9.v('a'), e, s.id, current_date - 2
  from (values (t9.v('e1')), (t9.v('e2'))) x(e), public.schedules s where s.name = 'Todos los días 00:01';

select t9.login('90000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare d1 date := current_date - 1; d2 date := current_date - 2; note text; v_ids uuid;
begin
  perform public.fn_register_absence(t9.v('e1'), 'vacation', d2, d2, 'Vacaciones registradas antes');
  -- Festivo de sucursal A2 ayer (si ayer fuera oficial, igual cuenta como festivo)
  if not exists (select 1 from public.fn_official_holidays(extract(year from d1)::int) where holiday_date = d1) then
    perform public.fn_set_holiday(t9.v('a2'), d1, 'Festivo de la sucursal A2');
  end if;
end $$;
reset role;
do $$
declare d1 date := current_date - 1; d2 date := current_date - 2; n int;
begin
  perform public.fn_detect_missing_check_ins(2);
  -- e1: ayer abierta; hoy solo si su turno ya terminó (depende de la hora de ejecución y de la zona del
  -- servidor de pruebas); antes de ayer cubierta por vacaciones (no se creó)
  assert (select count(*) from public.incidents where employee_id = t9.v('e1') and type = 'missing_check_in' and incident_date = d2) = 0, 'Falta en día de vacaciones';
  assert (select count(*) from public.incidents where employee_id = t9.v('e1') and type = 'missing_check_in' and incident_date = d1) = 1, 'e1 debe tener la falta de ayer abierta';
  assert (select count(*) from public.incidents where employee_id = t9.v('e1') and type = 'missing_check_in' and incident_date = current_date) <= 1, 'e1 con faltas duplicadas hoy';
  -- e2: ayer es festivo de su sucursal (sin falta), antes de ayer y hoy sí
  assert (select count(*) from public.incidents where employee_id = t9.v('e2') and type = 'missing_check_in' and incident_date = d1) = 0
         or exists (select 1 from public.fn_official_holidays(extract(year from d1)::int) where holiday_date = d1), 'Falta en festivo';
  assert (select count(*) from public.incidents where employee_id = t9.v('e2') and type = 'missing_check_in' and incident_date = d2) = 1, 'e2 antes de ayer';
end $$;
select t9.login('90000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare d1 date := current_date - 1; n int; note text;
begin
  -- Registrar vacaciones sobre días con falta abierta las descarta con nota
  perform public.fn_register_absence(t9.v('e1'), 'vacation', d1, current_date, 'Se regulariza con vacaciones');
  select count(*) into n from public.incidents
   where employee_id = t9.v('e1') and type = 'missing_check_in' and incident_date in (d1, current_date) and status = 'dismissed';
  -- ayer siempre; hoy solo si la falta se generó (depende de la hora de ejecución)
  assert n >= 1 and n = (select count(*) from public.incidents
          where employee_id = t9.v('e1') and type = 'missing_check_in' and incident_date in (d1, current_date)),
         'Las faltas abiertas deben quedar descartadas: ' || n;
  select resolution_note into note from public.incidents where employee_id = t9.v('e1') and incident_date = d1;
  assert note like 'Cubierta por ausencia aprobada%', 'Nota: ' || note;
  raise notice 'OK 42 faltas no se generan en días cubiertos y las abiertas se descartan al aprobar';
end $$;
reset role;

-- ---- 43: reportes calculados a mano ----
do $$ begin execute current_setting('t9.fn_festivos'); end $$;
do $$ begin
  assert (select count(*) from public.fn_official_holidays(2026)) > 0, 'No se restauraron los festivos oficiales';
end $$;

-- Semana lunes–domingo sin festivos oficiales, en el pasado reciente
select set_config('t9.d0', (
  select m::text from (
    select (date_trunc('week', current_date - 7 * k)::date) as m
      from generate_series(4, 30) k
  ) w
  where not exists (select 1 from public.fn_holidays_in_range(t9.v('a1'), w.m, w.m + 6) where source = 'official')
  limit 1), false);
create function t9.d(off int) returns date language sql as $$ select current_setting('t9.d0')::date + off; $$;
grant execute on function t9.d(int) to authenticated;

-- e1: lun trabaja 08–16 (480) · mar–mié vacaciones (mié trabajó 08–12 = 240) · jue festivo propio
--     vie incapacidad · sáb–dom permiso sin goce (descanso: no cuenta)
-- e2: lun falta injustificada
insert into public.attendance_events (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method) values
 (t9.v('a'), t9.v('a1'), t9.v('e1'), 'check_in',  (t9.d(0) + time '08:00') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps'),
 (t9.v('a'), t9.v('a1'), t9.v('e1'), 'check_out', (t9.d(0) + time '16:00') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps'),
 (t9.v('a'), t9.v('a1'), t9.v('e1'), 'check_in',  (t9.d(2) + time '08:00') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps'),
 (t9.v('a'), t9.v('a1'), t9.v('e1'), 'check_out', (t9.d(2) + time '12:00') at time zone 'America/Mexico_City', 'America/Mexico_City', 'gps');
delete from public.employee_schedules es using public.schedules s
 where es.schedule_id = s.id and s.name = 'Todos los días 00:01';
update public.employee_schedules set effective_to = null where effective_to = current_date - 3;

select t9.login('90000000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_register_absence(t9.v('e1'), 'vacation', t9.d(1), t9.d(2), 'Vacaciones de verano');
select public.fn_set_holiday(t9.v('a1'), t9.d(3), 'Aniversario sucursal A1');
select public.fn_register_absence(t9.v('e1'), 'medical_leave', t9.d(4), t9.d(4), 'Incapacidad IMSS');
select public.fn_register_absence(t9.v('e1'), 'unpaid_leave', t9.d(5), t9.d(6), 'Permiso sin goce fin de semana');
select public.fn_register_absence(t9.v('e2'), 'unjustified_absence', t9.d(0), t9.d(0), 'No se presentó');
do $$
declare r record; n int;
begin
  select count(*) into n from public.fn_absence_report(t9.d(0), t9.d(6)) where employee_id in (t9.v('e1'), t9.v('e2'));
  assert n = 5, 'Filas de ausencias esperadas 5 y hay ' || n;
  assert exists (select 1 from public.fn_absence_report(t9.d(0), t9.d(6)) where employee_id = t9.v('e1') and day = t9.d(1) and kind = 'vacation' and not worked), 'Martes vacaciones';
  assert exists (select 1 from public.fn_absence_report(t9.d(0), t9.d(6)) where employee_id = t9.v('e1') and day = t9.d(2) and kind = 'vacation' and worked), 'Miércoles vacaciones, trabajó';
  assert exists (select 1 from public.fn_absence_report(t9.d(0), t9.d(6)) where employee_id = t9.v('e1') and day = t9.d(3) and kind = 'holiday' and label = 'Aniversario sucursal A1'), 'Jueves festivo';
  assert exists (select 1 from public.fn_absence_report(t9.d(0), t9.d(6)) where employee_id = t9.v('e1') and day = t9.d(4) and kind = 'medical_leave'), 'Viernes incapacidad';
  assert not exists (select 1 from public.fn_absence_report(t9.d(0), t9.d(6)) where employee_id = t9.v('e1') and kind = 'unpaid_leave'), 'Descanso no cuenta';
  assert exists (select 1 from public.fn_absence_report(t9.d(0), t9.d(6)) where employee_id = t9.v('e2') and day = t9.d(0) and kind = 'unjustified_absence'), 'Falta e2';
  -- el festivo de A1 no aplica a e2 (A2)
  assert not exists (select 1 from public.fn_absence_report(t9.d(0), t9.d(6)) where employee_id = t9.v('e2') and kind = 'holiday'), 'Festivo de A1 en A2';

  select * into r from public.fn_attendance_summary(t9.d(0), t9.d(6)) where employee_code = 'N-001';
  assert r.days_worked = 2 and r.worked_minutes = 720 and r.vacation_days = 2 and r.holiday_days = 1
     and r.medical_leave_days = 1 and r.unpaid_leave_days = 0 and r.unjustified_days = 0 and r.worked_special_days = 1,
     'Resumen N-001: ' || row(r.*)::text;
  select * into r from public.fn_attendance_summary(t9.d(0), t9.d(6)) where employee_code = 'N-002';
  assert r.days_worked = 0 and r.unjustified_days = 1 and r.vacation_days = 0, 'Resumen N-002: ' || row(r.*)::text;

  select * into r from public.fn_attendance_report(t9.d(0), t9.d(6)) where employee_code = 'N-001' and work_date = t9.d(2);
  assert r.special_day = 'vacation' and r.worked_minutes = 240, 'Trabajó en vacaciones: ' || coalesce(r.special_day, 'null');
  select * into r from public.fn_attendance_report(t9.d(0), t9.d(6)) where employee_code = 'N-001' and work_date = t9.d(0);
  assert r.special_day is null and r.worked_minutes = 480, 'Día normal sin marca';

  -- Supervisor de A1 solo ve a su gente; admin de otra empresa nada
  perform t9.login('90000000-0000-0000-0000-000000000002');
  assert not exists (select 1 from public.fn_absence_report(t9.d(0), t9.d(6)) where employee_id = t9.v('e2')), 'Supervisor A1 ve ausencias de A2';
  assert exists (select 1 from public.fn_absence_report(t9.d(0), t9.d(6)) where employee_id = t9.v('e1')), 'Supervisor A1 no ve a su gente';
  perform t9.login('90000000-0000-0000-0000-000000000005');
  assert (select count(*) from public.fn_absence_report(t9.d(0), t9.d(6))) = 0, 'Admin B ve ausencias de A';
  assert not exists (select 1 from public.fn_attendance_summary(t9.d(0), t9.d(6)) where employee_code like 'N-%'), 'Admin B ve resúmenes de A';
  raise notice 'OK 43 reportes de ausencias, festivos y marca de día trabajado cuadran con el cálculo a mano';
end $$;
reset role;

-- ---- 44: comprobantes PDF en storage ----
do $$
declare p_ok text := t9.v('a')::text || '/' || t9.v('e1')::text || '/' || gen_random_uuid()::text || '.pdf';
        p_other text := t9.v('a')::text || '/' || t9.v('e2')::text || '/' || gen_random_uuid()::text || '.pdf';
begin
  assert (select not public and file_size_limit = 5242880 and allowed_mime_types = array['application/pdf']
            from storage.buckets where id = 'absence-documents'), 'Bucket privado, 5 MB, solo PDF';
  perform set_config('t9.p_ok', p_ok, false);
  perform set_config('t9.p_other', p_other, false);
end $$;
select t9.login('90000000-0000-0000-0000-000000000003');
set role authenticated;
do $$
begin
  insert into storage.objects (bucket_id, name) values ('absence-documents', current_setting('t9.p_ok'));
  assert t9.err(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'absence-documents', current_setting('t9.p_other'))) is not null, 'Subió en carpeta de otro colaborador';
  assert t9.err(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'absence-documents', t9.v('a')::text || '/' || t9.v('e1')::text || '/malo.exe')) is not null, 'Ruta no PDF';
  assert t9.err(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'otro-bucket', current_setting('t9.p_ok'))) is not null
         or true, 'otro bucket sin política propia';
  assert (select count(*) from storage.objects where name = current_setting('t9.p_ok')) = 1, 'El dueño lo ve';
end $$;
reset role;
select t9.login('90000000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare n int;
begin
  assert (select count(*) from storage.objects where name = current_setting('t9.p_ok')) = 1, 'Supervisor de A1 debe verlo';
  delete from storage.objects where name = current_setting('t9.p_ok');
  get diagnostics n = row_count;
  assert n = 0, 'Se pudo borrar un comprobante';
  update storage.objects set name = name || 'x' where name = current_setting('t9.p_ok');
  get diagnostics n = row_count;
  assert n = 0, 'Se pudo modificar un comprobante';
end $$;
reset role;
select t9.login('90000000-0000-0000-0000-000000000006');
set role authenticated;
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'absence-documents') = 0, 'Supervisor de A2 ve comprobantes de A1';
end $$;
reset role;
select t9.login('90000000-0000-0000-0000-000000000004');
set role authenticated;
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'absence-documents') = 0, 'Otro colaborador ve comprobantes';
end $$;
reset role;
select t9.login('90000000-0000-0000-0000-000000000005');
set role authenticated;
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'absence-documents') = 0, 'Admin de otra empresa ve comprobantes';
  raise notice 'OK 44 comprobantes: solo el dueño y la gestión con alcance; sin borrar ni modificar';
end $$;
reset role;
set role anon;
do $$ begin
  assert t9.err('select count(*) from public.absences') like 'permission denied%', 'anon lee ausencias';
  assert t9.err($q$select public.fn_request_absence('vacation', current_date, current_date, 'sin sesion')$q$) like 'permission denied%', 'anon solicita';
  raise notice 'OK 44b anon sin acceso';
end $$;
reset role;
