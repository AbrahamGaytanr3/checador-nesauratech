-- =====================================================================
-- Caso 50: editar las fechas de una comisión (fn_update_commission_dates).
-- Cubre: permisos y alcance, motivo, validaciones, días con registros, traslape,
-- comisión cancelada o terminada, auditoría y permisos de ejecución.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t15;
create function t15.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t15.v(k text) returns uuid language sql as $$
  select current_setting('t15.' || k)::uuid; $$;
grant usage on schema t15 to authenticated, anon;
grant execute on all functions in schema t15 to authenticated, anon;

insert into auth.users (id, email) values
 ('a1500000-0000-0000-0000-000000000001','admin@a15.mx'),
 ('a1500000-0000-0000-0000-000000000002','sup@a15.mx'),
 ('a1500000-0000-0000-0000-000000000003','colab1@a15.mx'),
 ('a1500000-0000-0000-0000-000000000004','colab2@a15.mx'),
 ('b1500000-0000-0000-0000-000000000001','admin@b15.mx');

select t15.login('a1500000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t15.a', public.fn_create_company('Empresa A15', 'S1', 'America/Mexico_City')::text, false);
reset role;
select t15.login('b1500000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t15.b', public.fn_create_company('Empresa B15', 'SB', 'America/Mexico_City')::text, false);
reset role;

select set_config('t15.s1', (select id::text from public.branches where company_id = t15.v('a')), false);
insert into public.branches (company_id, name, timezone) values (t15.v('a'), 'S2', 'America/Mexico_City');
select set_config('t15.s2', (select id::text from public.branches where company_id = t15.v('a') and name = 'S2'), false);

update public.profiles set company_id = t15.v('a') where id in
  ('a1500000-0000-0000-0000-000000000002','a1500000-0000-0000-0000-000000000003','a1500000-0000-0000-0000-000000000004');
insert into public.user_roles (user_id, company_id, role, branch_id) values
 ('a1500000-0000-0000-0000-000000000002', t15.v('a'), 'supervisor', t15.v('s1')),
 ('a1500000-0000-0000-0000-000000000003', t15.v('a'), 'collaborator', null),
 ('a1500000-0000-0000-0000-000000000004', t15.v('a'), 'collaborator', null);
insert into public.geofences (company_id, branch_id, center_lat, center_lng, radius_m)
values (t15.v('a'), t15.v('s1'), 21.019000, -101.257400, 100);
insert into public.employees (company_id, branch_id, user_id, employee_code, full_name) values
 (t15.v('a'), t15.v('s1'), 'a1500000-0000-0000-0000-000000000003', 'C-001', 'Colab S1'),
 (t15.v('a'), t15.v('s2'), 'a1500000-0000-0000-0000-000000000004', 'C-002', 'Colab S2');
select set_config('t15.e1', (select id::text from public.employees where employee_code = 'C-001' and company_id = t15.v('a')), false);
select set_config('t15.e2', (select id::text from public.employees where employee_code = 'C-002' and company_id = t15.v('a')), false);
select set_config('t15.hoy', ((now() at time zone 'America/Tijuana')::date)::text, false);

-- Comisiones de partida (creadas por el admin con la función oficial)
select t15.login('a1500000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t15.c1', public.fn_create_commission(t15.v('e1'), 'Obra Tijuana', 32.5149, -117.0382, 150,
  'America/Tijuana', current_setting('t15.hoy')::date, current_setting('t15.hoy')::date + 4)::text, false);
select set_config('t15.c2', public.fn_create_commission(t15.v('e2'), 'Cliente Tijuana', 32.5149, -117.0382, 150,
  'America/Tijuana', current_setting('t15.hoy')::date + 3, current_setting('t15.hoy')::date + 6)::text, false);
reset role;

-- ---------------------------------------------------------------------
-- 50a. Permisos y alcance
-- ---------------------------------------------------------------------
select t15.login('a1500000-0000-0000-0000-000000000003');
set role authenticated;
do $$
begin
  begin
    perform public.fn_update_commission_dates(t15.v('c1'), current_setting('t15.hoy')::date,
      current_setting('t15.hoy')::date + 6, 'Extiendo por una semana');
    assert false, 'Un colaborador no debe editar comisiones';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 50a colaborador no edita';
end $$;
reset role;

select t15.login('b1500000-0000-0000-0000-000000000001');
set role authenticated;
do $$
begin
  begin
    perform public.fn_update_commission_dates(t15.v('c1'), current_setting('t15.hoy')::date,
      current_setting('t15.hoy')::date + 6, 'Admin de otra empresa');
    assert false, 'Admin de otra empresa no debe editar';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 50a otra empresa no edita';
end $$;
reset role;

select t15.login('a1500000-0000-0000-0000-000000000002');
set role authenticated;
do $$
begin
  -- El supervisor de S1 no tiene alcance sobre el colaborador de S2
  begin
    perform public.fn_update_commission_dates(t15.v('c2'), current_setting('t15.hoy')::date + 3,
      current_setting('t15.hoy')::date + 8, 'Fuera de mi alcance');
    assert false, 'Supervisor sin alcance no debe editar';
  exception when insufficient_privilege then null; end;
  -- Sí puede con su colaborador (S1)
  perform public.fn_update_commission_dates(t15.v('c1'), current_setting('t15.hoy')::date,
    current_setting('t15.hoy')::date + 5, 'El cliente pidió un día más');
  assert (select ends_on from public.commissions where id = t15.v('c1')) = current_setting('t15.hoy')::date + 5,
    'Supervisor con alcance extiende';
  raise notice 'OK 50a alcance del supervisor';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 50b. Motivo y validaciones
-- ---------------------------------------------------------------------
select t15.login('a1500000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare h date := current_setting('t15.hoy')::date;
begin
  begin
    perform public.fn_update_commission_dates(t15.v('c1'), h, h + 6, 'corto');
    assert false, 'Motivo corto';
  exception when sqlstate '22023' then
    assert sqlerrm = 'reason_required', 'Mensaje de motivo: ' || sqlerrm;
  end;
  begin
    perform public.fn_update_commission_dates(t15.v('c1'), h + 3, h + 1, 'Fechas invertidas aquí');
    assert false, 'Fechas invertidas';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_dates', sqlerrm; end;
  begin
    perform public.fn_update_commission_dates(t15.v('c1'), h, h + 121, 'Demasiado larga la comisión');
    assert false, 'Más de 121 días';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_dates', sqlerrm; end;
  begin
    perform public.fn_update_commission_dates(t15.v('c1'), h, h + 5, 'Sin cambios en las fechas');
    assert false, 'Sin cambios';
  exception when sqlstate '22023' then assert sqlerrm = 'no_changes', sqlerrm; end;
  begin
    perform public.fn_update_commission_dates(t15.v('c1'), h, null, 'Fecha final vacía aquí');
    assert false, 'Fecha nula';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_dates', sqlerrm; end;
  begin
    perform public.fn_update_commission_dates(t15.v('c1'), h - 2, h + 5, 'Inicio hacia el pasado');
    assert false, 'Inicio en el pasado';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_dates', sqlerrm; end;
  raise notice 'OK 50b motivo y validaciones';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 50c. Guarda quién, cuándo y por qué; la auditoría registra el cambio
-- ---------------------------------------------------------------------
do $$
declare c public.commissions%rowtype;
begin
  select * into c from public.commissions where id = t15.v('c1');
  assert c.edited_by = 'a1500000-0000-0000-0000-000000000002'::uuid, 'edited_by';
  assert c.edited_at is not null and c.edit_reason = 'El cliente pidió un día más', 'edited_at / edit_reason';
  assert exists (select 1 from public.audit_logs where entity_id = t15.v('c1')::text and action = 'update'
                   and entity = 'commissions'), 'Auditoría del cambio';
  raise notice 'OK 50c auditoría y huella de edición';
end $$;

-- ---------------------------------------------------------------------
-- 50d. Días con registros: no se pueden quitar
-- ---------------------------------------------------------------------
select t15.login('a1500000-0000-0000-0000-000000000003');
set role authenticated;
do $$
declare r jsonb;
begin
  r := public.fn_register_attendance('check_in', gen_random_uuid(), 32.5149, -117.0382, 10);
  assert (r->>'ok')::boolean and r->>'commission_id' = t15.v('c1')::text, 'Llegada en la comisión: ' || r::text;
end $$;
reset role;

select t15.login('a1500000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare h date := current_setting('t15.hoy')::date;
begin
  -- Mover el inicio a mañana dejaría sin cobertura el día del registro
  begin
    perform public.fn_update_commission_dates(t15.v('c1'), h + 1, h + 5, 'Quiero empezar mañana');
    assert false, 'Inicio posterior al primer registro';
  exception when sqlstate '22023' then assert sqlerrm = 'dates_exclude_events', sqlerrm; end;
  -- Acortar para terminar hoy conserva el día del registro
  perform public.fn_update_commission_dates(t15.v('c1'), h, h, 'Se terminó la obra hoy mismo');
  assert (select ends_on from public.commissions where id = t15.v('c1')) = h, 'Acortada a hoy';
  assert (select count(*) from public.attendance_events where commission_id = t15.v('c1')) = 1, 'Registros intactos';
  raise notice 'OK 50d días con registros';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 50e. Traslape con otra comisión activa del mismo colaborador
-- ---------------------------------------------------------------------
select t15.login('a1500000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare h date := current_setting('t15.hoy')::date;
begin
  perform public.fn_create_commission(t15.v('e1'), 'Segundo destino', 32.5149, -117.0382, 150,
    'America/Tijuana', h + 2, h + 3);
  begin
    perform public.fn_update_commission_dates(t15.v('c1'), h, h + 2, 'Extiendo y choca con otra');
    assert false, 'Traslape';
  exception when sqlstate '23P01' then assert sqlerrm = 'commission_overlap', sqlerrm; end;
  assert (select ends_on from public.commissions where id = t15.v('c1')) = h, 'Nada cambió tras el traslape';
  raise notice 'OK 50e traslape';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 50f. Cancelada o terminada: no se edita
-- ---------------------------------------------------------------------
select t15.login('a1500000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare h date := current_setting('t15.hoy')::date;
begin
  perform public.fn_cancel_commission(t15.v('c2'), 'Ya no se necesita la comisión');
  begin
    perform public.fn_update_commission_dates(t15.v('c2'), h + 3, h + 9, 'Intento editar cancelada');
    assert false, 'Cancelada';
  exception when sqlstate '22023' then assert sqlerrm = 'commission_cancelled', sqlerrm; end;
end $$;
reset role;

insert into public.commissions (company_id, employee_id, destination_name, dest_lat, dest_lng, radius_m,
  timezone, starts_on, ends_on)
values (t15.v('a'), t15.v('e2'), 'Comisión vieja', 32.5149, -117.0382, 150, 'America/Tijuana',
  current_setting('t15.hoy')::date - 10, current_setting('t15.hoy')::date - 5);
select set_config('t15.old', (select id::text from public.commissions where destination_name = 'Comisión vieja'), false);

select t15.login('a1500000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare h date := current_setting('t15.hoy')::date;
begin
  begin
    perform public.fn_update_commission_dates(t15.v('old'), h - 10, h + 1, 'Reabrir una terminada');
    assert false, 'Terminada';
  exception when sqlstate '22023' then assert sqlerrm = 'commission_finished', sqlerrm; end;
  raise notice 'OK 50f cancelada y terminada';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 50g. Permisos de ejecución
-- ---------------------------------------------------------------------
do $$
begin
  assert not has_function_privilege('anon', 'public.fn_update_commission_dates(uuid,date,date,text)', 'execute'),
    'anon no debe ejecutar';
  assert has_function_privilege('authenticated', 'public.fn_update_commission_dates(uuid,date,date,text)', 'execute'),
    'authenticated sí';
  raise notice 'OK 50g permisos de ejecución';
end $$;
