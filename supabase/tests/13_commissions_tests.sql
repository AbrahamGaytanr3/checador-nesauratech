-- =====================================================================
-- Caso 48: comisiones (personal que trabaja temporalmente fuera de su sucursal).
-- Cubre: permisos y alcance, validaciones, traslape, registro contra el destino,
-- zona horaria de la comisión, QR no exigido en comisión, cancelación, RLS y auditoría.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t13;
create function t13.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t13.v(k text) returns uuid language sql as $$
  select current_setting('t13.' || k)::uuid; $$;
grant usage on schema t13 to authenticated, anon;
grant execute on all functions in schema t13 to authenticated, anon;

insert into auth.users (id, email) values
 ('a1300000-0000-0000-0000-000000000001','admin@a13.mx'),
 ('a1300000-0000-0000-0000-000000000002','sup@a13.mx'),
 ('a1300000-0000-0000-0000-000000000003','colab1@a13.mx'),
 ('a1300000-0000-0000-0000-000000000004','colab2@a13.mx'),
 ('b1300000-0000-0000-0000-000000000001','admin@b13.mx');

-- Empresa A (dos sucursales) y empresa B
select t13.login('a1300000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t13.a', public.fn_create_company('Empresa A13', 'S1', 'America/Mexico_City')::text, false);
reset role;
select t13.login('b1300000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t13.b', public.fn_create_company('Empresa B13', 'SB', 'America/Mexico_City')::text, false);
reset role;

select set_config('t13.s1', (select id::text from public.branches where company_id = t13.v('a')), false);
insert into public.branches (company_id, name, timezone) values (t13.v('a'), 'S2', 'America/Mexico_City');
select set_config('t13.s2', (select id::text from public.branches where company_id = t13.v('a') and name = 'S2'), false);
select set_config('t13.sb', (select id::text from public.branches where company_id = t13.v('b')), false);

update public.profiles set company_id = t13.v('a') where id in
  ('a1300000-0000-0000-0000-000000000002','a1300000-0000-0000-0000-000000000003','a1300000-0000-0000-0000-000000000004');
insert into public.user_roles (user_id, company_id, role, branch_id) values
 ('a1300000-0000-0000-0000-000000000002', t13.v('a'), 'supervisor', t13.v('s1')),
 ('a1300000-0000-0000-0000-000000000003', t13.v('a'), 'collaborator', null),
 ('a1300000-0000-0000-0000-000000000004', t13.v('a'), 'collaborator', null);
-- Geocerca de S1 (casa): 21.019, -101.2574, radio 100 m. S2 no tiene geocerca.
insert into public.geofences (company_id, branch_id, center_lat, center_lng, radius_m)
values (t13.v('a'), t13.v('s1'), 21.019000, -101.257400, 100);
insert into public.employees (company_id, branch_id, user_id, employee_code, full_name) values
 (t13.v('a'), t13.v('s1'), 'a1300000-0000-0000-0000-000000000003', 'C-001', 'Colab S1'),
 (t13.v('a'), t13.v('s2'), 'a1300000-0000-0000-0000-000000000004', 'C-002', 'Colab S2'),
 (t13.v('b'), t13.v('sb'), null, 'B-001', 'Colab B');
select set_config('t13.e1', (select id::text from public.employees where employee_code = 'C-001' and company_id = t13.v('a')), false);
select set_config('t13.e2', (select id::text from public.employees where employee_code = 'C-002' and company_id = t13.v('a')), false);
select set_config('t13.eb', (select id::text from public.employees where employee_code = 'B-001' and company_id = t13.v('b')), false);

-- Destino de las comisiones: Tijuana (zona horaria distinta a la de las sucursales)
-- 32.5149, -117.0382, radio 150 m
select set_config('t13.hoy', ((now() at time zone 'America/Tijuana')::date)::text, false);

-- ---------------------------------------------------------------------
-- 48a. Permisos y alcance al crear
-- ---------------------------------------------------------------------
select t13.login('a1300000-0000-0000-0000-000000000003');
set role authenticated;
do $$
begin
  begin
    perform public.fn_create_commission(t13.v('e1'), 'Obra Tijuana', 32.5149, -117.0382, 150,
      'America/Tijuana', current_setting('t13.hoy')::date, current_setting('t13.hoy')::date + 2);
    assert false, 'Un colaborador no debe crear comisiones';
  exception when others then
    assert sqlerrm = 'forbidden', 'Esperaba forbidden: ' || sqlerrm;
  end;
  raise notice 'OK 48a colaborador no crea comisiones';
end $$;
reset role;

select t13.login('a1300000-0000-0000-0000-000000000002');  -- supervisor de S1
set role authenticated;
do $$
declare c1 uuid;
begin
  -- Fuera de su alcance (colaborador de S2)
  begin
    perform public.fn_create_commission(t13.v('e2'), 'Obra Tijuana', 32.5149, -117.0382, 150,
      'America/Tijuana', current_setting('t13.hoy')::date, current_setting('t13.hoy')::date + 2);
    assert false, 'Supervisor fuera de alcance';
  exception when others then
    assert sqlerrm = 'forbidden', 'Esperaba forbidden: ' || sqlerrm;
  end;
  -- Colaborador de otra empresa
  begin
    perform public.fn_create_commission(t13.v('eb'), 'Obra Tijuana', 32.5149, -117.0382, 150,
      'America/Tijuana', current_setting('t13.hoy')::date, current_setting('t13.hoy')::date + 2);
    assert false, 'Colaborador de otra empresa';
  exception when others then
    assert sqlerrm = 'forbidden', 'Esperaba forbidden: ' || sqlerrm;
  end;

  -- Validaciones
  begin perform public.fn_create_commission(t13.v('e1'), 'ab', 32.5, -117.0, 150, 'America/Tijuana',
      current_setting('t13.hoy')::date, current_setting('t13.hoy')::date + 1);
    assert false; exception when others then assert sqlerrm = 'invalid_destination', sqlerrm; end;
  begin perform public.fn_create_commission(t13.v('e1'), 'Obra Tijuana', 95, -117.0, 150, 'America/Tijuana',
      current_setting('t13.hoy')::date, current_setting('t13.hoy')::date + 1);
    assert false; exception when others then assert sqlerrm = 'invalid_coordinates', sqlerrm; end;
  begin perform public.fn_create_commission(t13.v('e1'), 'Obra Tijuana', 32.5, -117.0, 5, 'America/Tijuana',
      current_setting('t13.hoy')::date, current_setting('t13.hoy')::date + 1);
    assert false; exception when others then assert sqlerrm = 'invalid_radius', sqlerrm; end;
  begin perform public.fn_create_commission(t13.v('e1'), 'Obra Tijuana', 32.5, -117.0, 150, 'Marte/Olimpo',
      current_setting('t13.hoy')::date, current_setting('t13.hoy')::date + 1);
    assert false; exception when others then assert sqlerrm = 'invalid_timezone', sqlerrm; end;
  begin perform public.fn_create_commission(t13.v('e1'), 'Obra Tijuana', 32.5, -117.0, 150, 'America/Tijuana',
      current_setting('t13.hoy')::date + 3, current_setting('t13.hoy')::date + 1);
    assert false; exception when others then assert sqlerrm = 'invalid_dates', sqlerrm; end;
  begin perform public.fn_create_commission(t13.v('e1'), 'Obra Tijuana', 32.5, -117.0, 150, 'America/Tijuana',
      current_setting('t13.hoy')::date - 10, current_setting('t13.hoy')::date - 5);
    assert false; exception when others then assert sqlerrm = 'invalid_dates', 'Terminada: ' || sqlerrm; end;
  begin perform public.fn_create_commission(t13.v('e1'), 'Obra Tijuana', 32.5, -117.0, 150, 'America/Tijuana',
      current_setting('t13.hoy')::date, current_setting('t13.hoy')::date + 130);
    assert false; exception when others then assert sqlerrm = 'invalid_dates', 'Más de 121 días: ' || sqlerrm; end;

  raise notice 'OK 48b validaciones y alcance del supervisor';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 48c. Sin comisión el registro se comporta igual que antes (casa = S1, método gps)
-- ---------------------------------------------------------------------
select t13.login('a1300000-0000-0000-0000-000000000003');
set role authenticated;
do $$
declare r jsonb;
begin
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert (r->>'ok')::boolean and r->>'method' = 'gps' and r->>'commission_id' is null, 'Sin comisión: ' || r::text;
  assert (select commission_id from public.attendance_events where id = (r->>'event_id')::uuid) is null, 'Evento con commission_id';
  r := public.fn_register_attendance('check_out', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert (r->>'ok')::boolean, 'Salida en casa: ' || r::text;
  -- Allá (destino) todavía no se puede: no hay comisión
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 32.5149, -117.0382, 10);
  assert r->>'code' = 'outside_geofence', 'Destino sin comisión: ' || r::text;
  assert (public.fn_my_attendance_state()->'commission') = 'null'::jsonb, 'Estado con comisión inexistente';
  raise notice 'OK 48c sin comisión nada cambia';
end $$;
reset role;

-- La sucursal S1 pasa a GPS + QR para probar que la comisión no exige QR (regla B)
update public.branches set registration_method = 'gps_qr' where id = t13.v('s1');

-- ---------------------------------------------------------------------
-- 48d. Supervisor crea la comisión de su colaborador; admin la de S2; traslape
-- ---------------------------------------------------------------------
select t13.login('a1300000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare c1 uuid;
begin
  c1 := public.fn_create_commission(t13.v('e1'), '  Obra Tijuana  ', 32.5149, -117.0382, 150, 'America/Tijuana',
          current_setting('t13.hoy')::date - 1, current_setting('t13.hoy')::date + 2, 'Instalación de racks');
  perform set_config('t13.c1', c1::text, false);
  assert (select destination_name from public.commissions where id = c1) = 'Obra Tijuana', 'Nombre sin recortar';
  assert (select status from public.commissions where id = c1) = 'active', 'Estado inicial';

  -- Traslape con la misma persona
  begin
    perform public.fn_create_commission(t13.v('e1'), 'Otra obra', 32.5, -117.0, 100, 'America/Tijuana',
      current_setting('t13.hoy')::date + 1, current_setting('t13.hoy')::date + 5);
    assert false, 'Traslape permitido';
  exception when others then
    assert sqlerrm = 'commission_overlap', 'Esperaba commission_overlap: ' || sqlerrm;
  end;
  -- Otras fechas, sin traslape: sí
  perform public.fn_create_commission(t13.v('e1'), 'Otra obra', 32.5, -117.0, 100, 'America/Tijuana',
      current_setting('t13.hoy')::date + 3, current_setting('t13.hoy')::date + 5);
  raise notice 'OK 48d supervisor crea comisión; traslape rechazado';
end $$;
reset role;

select t13.login('a1300000-0000-0000-0000-000000000001');  -- admin: cualquier colaborador de la empresa
set role authenticated;
do $$
begin
  perform set_config('t13.c2', public.fn_create_commission(t13.v('e2'), 'Obra Tijuana', 32.5149, -117.0382, 150,
    'America/Tijuana', current_setting('t13.hoy')::date - 1, current_setting('t13.hoy')::date + 2)::text, false);
  raise notice 'OK 48e admin crea comisión en cualquier sucursal';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 48f. Registro con comisión vigente (colaborador S1: S1 exige QR, la comisión no)
-- ---------------------------------------------------------------------
select t13.login('a1300000-0000-0000-0000-000000000003');
set role authenticated;
do $$
declare r jsonb; s jsonb;
begin
  -- Regla C: en casa ya no puede mientras dure la comisión
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert r->>'code' = 'outside_geofence' and r->>'message' like '%Obra Tijuana%', 'En casa con comisión: ' || r::text;

  s := public.fn_my_attendance_state();
  assert s->>'method' = 'gps' and s->>'timezone' = 'America/Tijuana'
     and s->'commission'->>'destination_name' = 'Obra Tijuana'
     and (s->'commission'->>'arrived')::boolean = false, 'Estado con comisión: ' || s::text;

  -- Fuera del radio (+tolerancia) del destino
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 32.5300, -117.0382, 10);
  assert r->>'code' = 'outside_geofence', 'Lejos del destino: ' || r::text;
  -- Sin GPS
  r := public.fn_register_attendance('check_in', gen_random_uuid(), null, null, null);
  assert r->>'code' = 'gps_required', 'Sin GPS: ' || r::text;
  -- Llegada: dentro del destino, sin QR (regla B)
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 32.5149, -117.0382, 10);
  assert (r->>'ok')::boolean and r->>'method' = 'gps' and r->>'timezone' = 'America/Tijuana'
     and r->>'commission_id' = t13.v('c1')::text, 'Llegada: ' || r::text;
  assert (select method::text from public.attendance_events where id = (r->>'event_id')::uuid) = 'gps', 'Método del evento';
  assert (select qr_token_id from public.attendance_events where id = (r->>'event_id')::uuid) is null, 'QR en comisión';

  s := public.fn_my_attendance_state();
  assert (s->'commission'->>'arrived')::boolean, 'arrived debe ser true: ' || s::text;

  -- Descanso y salida también contra el destino
  r := public.fn_register_attendance('break_start', gen_random_uuid(), 32.5149, -117.0382, 10);
  assert (r->>'ok')::boolean, 'Descanso: ' || r::text;
  r := public.fn_register_attendance('break_end', gen_random_uuid(), 32.5149, -117.0382, 10);
  assert (r->>'ok')::boolean, 'Fin de descanso: ' || r::text;
  r := public.fn_register_attendance('check_out', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert r->>'code' = 'outside_geofence', 'Salida en casa con comisión: ' || r::text;
  r := public.fn_register_attendance('check_out', gen_random_uuid(), 32.5150, -117.0383, 10);
  assert (r->>'ok')::boolean, 'Salida en destino: ' || r::text;

  -- Idempotencia intacta
  declare k uuid := gen_random_uuid(); r2 jsonb;
  begin
    r  := public.fn_register_attendance('check_in', k, 32.5149, -117.0382, 10);
    r2 := public.fn_register_attendance('check_in', k, 32.5149, -117.0382, 10);
    assert r2->>'code' = 'replayed' and r2->>'event_id' = r->>'event_id', 'Reintento: ' || r2::text;
  end;
  raise notice 'OK 48f registro contra el destino, sin QR, zona horaria de la comisión';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 48g. Colaborador de S2 (sin geocerca propia) puede registrar en el destino
-- ---------------------------------------------------------------------
select t13.login('a1300000-0000-0000-0000-000000000004');
set role authenticated;
do $$
declare r jsonb;
begin
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 32.5149, -117.0382, 10);
  assert (r->>'ok')::boolean and r->>'commission_id' = t13.v('c2')::text, 'S2 en destino: ' || r::text;
  raise notice 'OK 48g colaborador sin geocerca de sucursal registra en el destino';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 48h. RLS: cada quien ve lo que le corresponde; nadie escribe directo
-- ---------------------------------------------------------------------
select t13.login('a1300000-0000-0000-0000-000000000003');
set role authenticated;
do $$
begin
  assert (select count(*) from public.commissions) = 2, 'Colab S1 ve solo las suyas (2): ' || (select count(*) from public.commissions);
  assert (select count(*) from public.commissions where employee_id <> t13.v('e1')) = 0, 'Colab S1 ve ajenas';
  begin
    insert into public.commissions (company_id, employee_id, destination_name, dest_lat, dest_lng, radius_m, timezone, starts_on, ends_on)
    values (t13.v('a'), t13.v('e1'), 'Directa', 1, 1, 100, 'America/Tijuana', current_date, current_date);
    assert false, 'Insert directo permitido';
  exception when insufficient_privilege then null; end;
  begin
    update public.commissions set radius_m = 5000;
    assert false, 'Update directo permitido';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.commissions;
    assert false, 'Delete directo permitido';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 48h1 colaborador ve lo suyo y no escribe directo';
end $$;
reset role;

select t13.login('a1300000-0000-0000-0000-000000000002');  -- supervisor S1
set role authenticated;
do $$
begin
  assert (select count(*) from public.commissions) = 2, 'Supervisor S1 ve las de S1 (2): ' || (select count(*) from public.commissions);
  assert (select count(*) from public.commissions where employee_id = t13.v('e2')) = 0, 'Supervisor S1 ve las de S2';
  raise notice 'OK 48h2 supervisor limitado a su sucursal';
end $$;
reset role;

select t13.login('a1300000-0000-0000-0000-000000000001');  -- admin A
set role authenticated;
do $$ begin
  assert (select count(*) from public.commissions) = 3, 'Admin A ve las 3: ' || (select count(*) from public.commissions);
  raise notice 'OK 48h3 admin ve toda la empresa';
end $$;
reset role;

select t13.login('b1300000-0000-0000-0000-000000000001');  -- admin B
set role authenticated;
do $$
begin
  assert (select count(*) from public.commissions) = 0, 'Admin B ve comisiones de A';
  begin
    perform public.fn_cancel_commission(t13.v('c1'), 'Intento de otra empresa');
    assert false, 'Admin B canceló comisión de A';
  exception when others then assert sqlerrm = 'forbidden', 'Esperaba forbidden: ' || sqlerrm; end;
  raise notice 'OK 48h4 aislamiento entre empresas';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 48i. Cancelación: motivo, permisos, efectos y conservación de registros
-- ---------------------------------------------------------------------
select t13.login('a1300000-0000-0000-0000-000000000003');
set role authenticated;
do $$ begin
  begin perform public.fn_cancel_commission(t13.v('c1'), 'Quiero cancelar mi comisión');
    assert false; exception when others then assert sqlerrm = 'forbidden', sqlerrm; end;
end $$;
reset role;

select t13.login('a1300000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare n_events int;
begin
  begin perform public.fn_cancel_commission(t13.v('c1'), 'corto');
    assert false; exception when others then assert sqlerrm = 'reason_required', sqlerrm; end;
  begin perform public.fn_cancel_commission(t13.v('c2'), 'Fuera de mi alcance de supervisor');
    assert false; exception when others then assert sqlerrm = 'forbidden', 'Supervisor ajeno: ' || sqlerrm; end;

  perform public.fn_cancel_commission(t13.v('c1'), 'Se suspendió el trabajo en Tijuana');
  assert (select status from public.commissions where id = t13.v('c1')) = 'cancelled', 'No quedó cancelada';
  begin perform public.fn_cancel_commission(t13.v('c1'), 'Se suspendió el trabajo en Tijuana');
    assert false; exception when others then assert sqlerrm = 'already_cancelled', sqlerrm; end;

  -- Los registros hechos en la comisión siguen ahí
  select count(*) into n_events from public.attendance_events where commission_id = t13.v('c1');
  assert n_events >= 4, 'Se perdieron registros de la comisión: ' || n_events;

  -- Una comisión cancelada libera las fechas
  perform public.fn_create_commission(t13.v('e1'), 'Obra Tijuana 2', 32.5149, -117.0382, 150, 'America/Tijuana',
    current_setting('t13.hoy')::date, current_setting('t13.hoy')::date + 1);
  raise notice 'OK 48i cancelación con motivo, alcance y registros conservados';
end $$;
reset role;

-- Cancelamos también la segunda comisión del colaborador (la nueva) para volver a casa
select t13.login('a1300000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare c uuid;
begin
  select id into c from public.commissions where employee_id = t13.v('e1') and destination_name = 'Obra Tijuana 2';
  perform public.fn_cancel_commission(c, 'Prueba de regreso a la sucursal');
  -- Las comisiones futuras (+3..+5) no están vigentes hoy
end $$;
reset role;

select t13.login('a1300000-0000-0000-0000-000000000003');
set role authenticated;
do $$
declare r jsonb;
begin
  assert (public.fn_my_attendance_state()->'commission') = 'null'::jsonb, 'Aún hay comisión vigente';
  assert public.fn_my_attendance_state()->>'method' = 'gps_qr', 'Método no volvió al de la sucursal';
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 21.019000, -101.257400, 10);
  assert r->>'code' = 'qr_required', 'Con la comisión cancelada vuelve el QR de la sucursal: ' || r::text;
  raise notice 'OK 48j al cancelar vuelve el comportamiento normal de la sucursal';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 48k. Auditoría
-- ---------------------------------------------------------------------
do $$
begin
  assert (select count(*) from public.audit_logs where entity = 'commissions' and action = 'insert' and company_id = t13.v('a')) >= 4,
    'Falta auditoría de altas';
  assert (select count(*) from public.audit_logs where entity = 'commissions' and action = 'update' and company_id = t13.v('a')) >= 2,
    'Falta auditoría de cancelaciones';
  raise notice 'OK 48k auditoría de altas y cancelaciones';
end $$;

select set_config('request.jwt.claim.sub', '', false);
