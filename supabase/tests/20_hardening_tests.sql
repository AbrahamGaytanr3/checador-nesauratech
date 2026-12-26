-- =====================================================================
-- Caso 54: endurecimiento previo a producción (migración 010).
-- 54a hora propia rechazada · 54b nadie se corrige a sí mismo salvo el admin · 54c bitácora de descargas
-- 54d tope de solicitudes · 54e el cliente no puede reactivar el registro sin conexión
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t20;
create function t20.login(n int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', 'a2000000-0000-0000-0000-00000000000' || n, false); $$;
-- Devuelve el mensaje de error de una sentencia, o 'OK' si no falló.
create function t20.err(q text) returns text language plpgsql as $$
begin execute q; return 'OK'; exception when others then return sqlerrm; end $$;
grant usage on schema t20 to authenticated, anon;
grant execute on all functions in schema t20 to authenticated, anon;

insert into auth.users (id, email) values
 ('a2000000-0000-0000-0000-000000000001','admin@a20.mx'),
 ('a2000000-0000-0000-0000-000000000002','sup@a20.mx'),
 ('a2000000-0000-0000-0000-000000000003','colab@a20.mx');
insert into public.companies (id, name) values ('c2000000-0000-0000-0000-000000000001','Empresa 20');
insert into public.branches (id, company_id, name, timezone) values
 ('b2000000-0000-0000-0000-000000000001','c2000000-0000-0000-0000-000000000001','S1','America/Mexico_City');
insert into public.geofences (company_id, branch_id, name, center_lat, center_lng, radius_m) values
 ('c2000000-0000-0000-0000-000000000001','b2000000-0000-0000-0000-000000000001','G', 21.12, -101.68, 100);
update public.profiles set company_id = 'c2000000-0000-0000-0000-000000000001' where id::text like 'a2000000%';
insert into public.user_roles (user_id, company_id, role) values
 ('a2000000-0000-0000-0000-000000000001','c2000000-0000-0000-0000-000000000001','admin'),
 ('a2000000-0000-0000-0000-000000000002','c2000000-0000-0000-0000-000000000001','supervisor'),
 ('a2000000-0000-0000-0000-000000000003','c2000000-0000-0000-0000-000000000001','collaborator');
insert into public.employees (id, company_id, branch_id, employee_code, full_name, user_id) values
 ('e2000000-0000-0000-0000-000000000001','c2000000-0000-0000-0000-000000000001','b2000000-0000-0000-0000-000000000001','A','Admin','a2000000-0000-0000-0000-000000000001'),
 ('e2000000-0000-0000-0000-000000000002','c2000000-0000-0000-0000-000000000001','b2000000-0000-0000-0000-000000000001','S','Super','a2000000-0000-0000-0000-000000000002'),
 ('e2000000-0000-0000-0000-000000000003','c2000000-0000-0000-0000-000000000001','b2000000-0000-0000-0000-000000000001','C','Colab','a2000000-0000-0000-0000-000000000003');

set role authenticated;
do $$
declare r jsonb; ev uuid; q uuid; m text; k int;
  c_alt constant text := 'select public.fn_register_alternative_attendance(%L, ''check_in'', now() - interval ''2 hours'', ''no_power'', ''Se fue la luz en la sucursal'')';
  c_add constant text := 'select public.fn_correct_attendance(''add'', ''Olvidó registrar su entrada'', null, %L, ''check_in'', now() - interval ''3 hours'')';
begin
  -- 54a
  perform t20.login(3);
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.12, -101.68, 10, null, now() - interval '1 hour');
  assert r->>'code' = 'offline_disabled', 'FALLA 54a: aceptó una hora elegida por el colaborador: ' || r::text;
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.12, -101.68, 10);
  assert (r->>'ok')::boolean and r->>'origin' = 'online', 'FALLA 54a: el registro normal dejó de funcionar: ' || r::text;
  assert abs(extract(epoch from (r->>'server_timestamp')::timestamptz - clock_timestamp())) < 5, 'FALLA 54a: hora no oficial';
  raise notice 'OK 54a sin hora propia; registro normal intacto';

  -- 54b: el supervisor no actúa sobre sí mismo, sí sobre otros
  perform t20.login(2);
  m := t20.err(format(c_alt, 'e2000000-0000-0000-0000-000000000002'));
  assert m = 'self_action_forbidden', 'FALLA 54b alterno propio: ' || m;
  m := t20.err(format(c_add, 'e2000000-0000-0000-0000-000000000002'));
  assert m = 'self_action_forbidden', 'FALLA 54b alta propia: ' || m;
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.12, -101.68, 10);
  ev := (r->>'event_id')::uuid;
  m := t20.err(format('select public.fn_correct_attendance(''void'', ''Quiero quitar mi registro'', %L)', ev));
  assert m = 'self_action_forbidden', 'FALLA 54b anulación propia: ' || m;
  q := public.fn_request_attendance_correction((now() at time zone 'America/Mexico_City')::date, 'clarify', 'Aclaro que llegué a tiempo');
  m := t20.err(format('select public.fn_decide_attendance_correction(%L, true)', q));
  assert m = 'self_action_forbidden', 'FALLA 54b aprobación propia: ' || m;
  m := t20.err(format(c_alt, 'e2000000-0000-0000-0000-000000000003'));
  assert m = 'OK', 'FALLA 54b el supervisor ya no puede con su personal: ' || m;
  -- el administrador resuelve la del supervisor y conserva la facultad sobre su propio registro
  perform t20.login(1);
  perform public.fn_decide_attendance_correction(q, true);
  m := t20.err(format(c_alt, 'e2000000-0000-0000-0000-000000000001'));
  assert m = 'OK', 'FALLA 54b administrador: ' || m;
  raise notice 'OK 54b segregación de funciones';

  -- 54c
  perform t20.login(3);
  m := t20.err(format('select public.fn_log_export(''pdf'', current_date, current_date, null, null, %L)', repeat('a', 64)));
  assert m = 'forbidden', 'FALLA 54c colaborador escribe bitácora: ' || m;
  perform t20.login(2);
  m := t20.err('select public.fn_log_export(''pdf'', current_date, current_date, null, null, ''falsa'')');
  assert m = 'invalid_hash', 'FALLA 54c huella falsa: ' || m;
  m := t20.err(format('select public.fn_log_export(''pdf'', current_date, current_date, null, null, %L)', repeat('a', 64)));
  assert m = 'OK', 'FALLA 54c supervisor: ' || m;
  raise notice 'OK 54c bitácora de descargas';
  assert exists (select 1 from public.fn_jornada_report(current_date - 2, current_date + 1, null, 'e2000000-0000-0000-0000-000000000003')
                  where origin = 'alternative'), 'FALLA 54f: el registro alterno no se distingue en el reporte';

  -- 54d
  perform t20.login(3);
  for k in 1..20 loop
    perform public.fn_request_attendance_correction((now() at time zone 'America/Mexico_City')::date, 'clarify', 'Solicitud de prueba ' || k);
  end loop;
  m := t20.err('select public.fn_request_attendance_correction((now() at time zone ''America/Mexico_City'')::date, ''clarify'', ''Una solicitud más'')');
  assert m = 'too_many_pending', 'FALLA 54d: ' || m;
  raise notice 'OK 54d tope de solicitudes';

  -- 54e
  perform t20.login(1);
  m := t20.err('update public.companies set offline_max_hours = 72');
  assert m like 'permission denied%', 'FALLA 54e: ' || m;
  assert not has_function_privilege('authenticated', 'public.app_assert_not_self(uuid,uuid)', 'execute'), 'FALLA 54e helper expuesto';
  raise notice 'OK 54e';

  -- 54g: el estado avisa el día de teletrabajo y el registro coincide (sin ubicación ni QR)
  update public.companies set registration_method = 'qr';
  update public.employees set work_mode = 'remote' where id = 'e2000000-0000-0000-0000-000000000003';
  perform t20.login(3);
  assert (public.fn_my_attendance_state()->>'remote_today')::boolean, 'FALLA 54g: no avisa teletrabajo';
  r := public.fn_register_attendance('check_out', gen_random_uuid());
  assert (r->>'ok')::boolean and r->>'method' = 'remote', 'FALLA 54g: ' || r::text;
  perform t20.login(2);
  assert not (public.fn_my_attendance_state()->>'remote_today')::boolean, 'FALLA 54g: marca teletrabajo a un presencial';
  raise notice 'OK 54g teletrabajo';
end $$;
reset role;
select 'OK caso 54: endurecimiento' as resultado;
