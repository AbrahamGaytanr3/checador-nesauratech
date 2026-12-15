-- =====================================================================
-- Caso 51: turno especial de la comisión (fn_set_commission_shift / fn_clear_commission_shift).
-- Cubre: permisos y alcance, validaciones, recorte y restauración de asignaciones, cambio de
-- turno, edición de fechas, comisión en curso, cancelación, horario original inactivo,
-- comisiones terminadas o canceladas y permisos de ejecución.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t16;
create function t16.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t16.v(k text) returns uuid language sql as $$
  select current_setting('t16.' || k)::uuid; $$;
create function t16.hoy() returns date language sql as $$
  select current_setting('t16.hoy')::date; $$;
-- "origen..fin" de cada asignación del colaborador, ordenadas; ∞ = sin fin.
create function t16.ranges(p_emp uuid) returns text language sql as $$
  select coalesce(string_agg(
    (case when s.is_special then 'E' else 'N' end) || ':' ||
    (es.effective_from - t16.hoy()) || '..' || coalesce((es.effective_to - t16.hoy())::text, 'inf'),
    ' | ' order by es.effective_from), '-')
  from public.employee_schedules es join public.schedules s on s.id = es.schedule_id
  where es.employee_id = p_emp; $$;
grant usage on schema t16 to authenticated, anon;
grant execute on all functions in schema t16 to authenticated, anon;

insert into auth.users (id, email) values
 ('a1600000-0000-0000-0000-000000000001','admin@a16.mx'),
 ('a1600000-0000-0000-0000-000000000002','sup@a16.mx'),
 ('a1600000-0000-0000-0000-000000000003','colab@a16.mx'),
 ('b1600000-0000-0000-0000-000000000001','admin@b16.mx');

select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t16.a', public.fn_create_company('Empresa A16', 'S1', 'America/Mexico_City')::text, false);
reset role;

select set_config('t16.s1', (select id::text from public.branches where company_id = t16.v('a')), false);
insert into public.branches (company_id, name, timezone) values (t16.v('a'), 'S2', 'America/Mexico_City');
select set_config('t16.s2', (select id::text from public.branches where company_id = t16.v('a') and name = 'S2'), false);
update public.profiles set company_id = t16.v('a') where id in
  ('a1600000-0000-0000-0000-000000000002','a1600000-0000-0000-0000-000000000003');
insert into public.user_roles (user_id, company_id, role, branch_id) values
 ('a1600000-0000-0000-0000-000000000002', t16.v('a'), 'supervisor', t16.v('s2')),   -- supervisor de OTRA sucursal
 ('a1600000-0000-0000-0000-000000000003', t16.v('a'), 'collaborator', null);

insert into public.employees (company_id, branch_id, user_id, employee_code, full_name) values
 (t16.v('a'), t16.v('s1'), 'a1600000-0000-0000-0000-000000000003', 'K-01', 'Colab uno'),
 (t16.v('a'), t16.v('s1'), null, 'K-02', 'Colab dos'),
 (t16.v('a'), t16.v('s1'), null, 'K-03', 'Colab tres'),
 (t16.v('a'), t16.v('s1'), null, 'K-04', 'Colab cuatro'),
 (t16.v('a'), t16.v('s1'), null, 'K-05', 'Colab cinco'),
 (t16.v('a'), t16.v('s1'), null, 'K-06', 'Colab seis');
select set_config('t16.e1', (select id::text from public.employees where employee_code='K-01' and company_id=t16.v('a')), false);
select set_config('t16.e2', (select id::text from public.employees where employee_code='K-02' and company_id=t16.v('a')), false);
select set_config('t16.e3', (select id::text from public.employees where employee_code='K-03' and company_id=t16.v('a')), false);
select set_config('t16.e4', (select id::text from public.employees where employee_code='K-04' and company_id=t16.v('a')), false);
select set_config('t16.e5', (select id::text from public.employees where employee_code='K-05' and company_id=t16.v('a')), false);
select set_config('t16.e6', (select id::text from public.employees where employee_code='K-06' and company_id=t16.v('a')), false);
select set_config('t16.hoy', ((now() at time zone 'America/Tijuana')::date)::text, false);

insert into public.schedules (company_id, branch_id, name, start_time, end_time)
  values (t16.v('a'), t16.v('s1'), 'Normal', '09:00', '18:00');
insert into public.schedules (company_id, branch_id, name, start_time, end_time)
  values (t16.v('a'), t16.v('s1'), 'Apagado', '07:00', '15:00');
select set_config('t16.norm', (select id::text from public.schedules where name='Normal' and company_id=t16.v('a')), false);
select set_config('t16.off',  (select id::text from public.schedules where name='Apagado' and company_id=t16.v('a')), false);

-- e1: horario normal abierto desde hace 30 días; e2: sin horario; e3: asignación corta dentro de la comisión;
-- e4: asignación que empieza dentro de la comisión y sigue abierta; e5: horario original desactivado; e6: normal abierto.
insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from, effective_to) values
 (t16.v('a'), t16.v('e1'), t16.v('norm'), t16.hoy() - 30, null),
 (t16.v('a'), t16.v('e3'), t16.v('norm'), t16.hoy() + 11, t16.hoy() + 12),
 (t16.v('a'), t16.v('e4'), t16.v('norm'), t16.hoy() + 12, null),
 (t16.v('a'), t16.v('e6'), t16.v('norm'), t16.hoy() - 30, null);
-- e5: el trigger no deja asignar horarios inactivos, así que se asigna y después se apaga el horario.
insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from, effective_to)
  values (t16.v('a'), t16.v('e5'), t16.v('off'), t16.hoy() - 30, null);
update public.schedules set active = false where id = t16.v('off');

-- Comisiones de partida (creadas por el admin con la función oficial)
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t16.c1', public.fn_create_commission(t16.v('e1'), 'Obra Tijuana', 32.5149, -117.0382, 150, 'America/Tijuana', t16.hoy() + 10, t16.hoy() + 14)::text, false);
select set_config('t16.c2', public.fn_create_commission(t16.v('e2'), 'Cliente Tijuana', 32.5149, -117.0382, 150, 'America/Tijuana', t16.hoy() + 10, t16.hoy() + 13)::text, false);
select set_config('t16.c3', public.fn_create_commission(t16.v('e3'), 'Obra Norte', 32.5149, -117.0382, 150, 'America/Tijuana', t16.hoy() + 10, t16.hoy() + 14)::text, false);
select set_config('t16.c4', public.fn_create_commission(t16.v('e4'), 'Obra Sur', 32.5149, -117.0382, 150, 'America/Tijuana', t16.hoy() + 10, t16.hoy() + 14)::text, false);
select set_config('t16.c5', public.fn_create_commission(t16.v('e5'), 'Obra Este', 32.5149, -117.0382, 150, 'America/Tijuana', t16.hoy() + 10, t16.hoy() + 14)::text, false);
select set_config('t16.c6', public.fn_create_commission(t16.v('e6'), 'Obra Oeste', 32.5149, -117.0382, 150, 'America/Tijuana', t16.hoy() - 2, t16.hoy() + 3)::text, false);
reset role;

-- ---------------------------------------------------------------------
-- 51a. Permisos y alcance
-- ---------------------------------------------------------------------
select t16.login('a1600000-0000-0000-0000-000000000003');
set role authenticated;
do $$
begin
  begin
    perform public.fn_set_commission_shift(t16.v('c1'), '08:00', '17:00', 30, 10, array[1,2,3,4,5]::smallint[]);
    assert false, 'Un colaborador no debe poner turnos';
  exception when insufficient_privilege then null; end;
  begin
    perform public.fn_clear_commission_shift(t16.v('c1'));
    assert false, 'Un colaborador no debe quitar turnos';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 51a colaborador no edita turnos';
end $$;
reset role;

select t16.login('a1600000-0000-0000-0000-000000000002');
set role authenticated;
do $$
begin
  begin
    perform public.fn_set_commission_shift(t16.v('c1'), '08:00', '17:00', 30, 10, array[1,2,3,4,5]::smallint[]);
    assert false, 'Un supervisor de otra sucursal no debe poner turnos';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 51a supervisor de otra sucursal sin alcance';
end $$;
reset role;

select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
do $$
begin
  begin
    perform public.fn_set_commission_shift(t16.v('c1'), '08:00', '08:00', 30, 10, array[1,2,3,4,5]::smallint[]);
    assert false, 'Entrada = salida no es válido';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_shift', sqlerrm; end;
  begin
    perform public.fn_set_commission_shift(t16.v('c1'), '08:00', '17:00', 241, 10, array[1,2,3,4,5]::smallint[]);
    assert false, 'Descanso > 240';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_shift', sqlerrm; end;
  begin
    perform public.fn_set_commission_shift(t16.v('c1'), '08:00', '17:00', 30, 121, array[1,2,3,4,5]::smallint[]);
    assert false, 'Tolerancia > 120';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_shift', sqlerrm; end;
  begin
    perform public.fn_set_commission_shift(t16.v('c1'), '08:00', '17:00', 30, 10, '{}'::smallint[]);
    assert false, 'Sin días';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_shift', sqlerrm; end;
  begin
    perform public.fn_set_commission_shift(t16.v('c1'), '08:00', '17:00', 30, 10, array[8]::smallint[]);
    assert false, 'Día 8';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_shift', sqlerrm; end;
  begin
    perform public.fn_clear_commission_shift(t16.v('c1'));
    assert false, 'Sin turno que quitar';
  exception when sqlstate '22023' then assert sqlerrm = 'no_shift', sqlerrm; end;
  raise notice 'OK 51b validaciones';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 51c. Recorta el horario abierto: antes · turno especial · después
-- ---------------------------------------------------------------------
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_set_commission_shift(t16.v('c1'), '08:00', '17:00', 30, 10, array[1,2,3,4,5]::smallint[]);
reset role;
do $$
declare v_s public.schedules%rowtype;
begin
  assert t16.ranges(t16.v('e1')) = 'N:-30..9 | E:10..14 | N:15..inf', t16.ranges(t16.v('e1'));
  select s.* into v_s from public.commissions c join public.schedules s on s.id = (c.shift->>'schedule_id')::uuid where c.id = t16.v('c1');
  assert v_s.is_special and v_s.active, 'el turno es especial y activo';
  assert v_s.branch_id = t16.v('s1'), 'del mismo branch que el colaborador';
  assert v_s.name = 'Comisión: Obra Tijuana', v_s.name;
  assert v_s.start_time = '08:00' and v_s.end_time = '17:00' and v_s.break_minutes = 30, 'datos del turno';
  raise notice 'OK 51c recorta antes/durante/después';
end $$;

-- 51d. Cambiar el turno reutiliza el mismo horario especial y deja igual la estructura
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_set_commission_shift(t16.v('c1'), '22:00', '06:00', 0, 15, array[1,2,3,4,5,6]::smallint[]);
reset role;
do $$
begin
  assert t16.ranges(t16.v('e1')) = 'N:-30..9 | E:10..14 | N:15..inf', t16.ranges(t16.v('e1'));
  assert (select count(*) from public.schedules where is_special and company_id = t16.v('a')) = 1, 'un solo horario especial';
  assert (select crosses_midnight from public.schedules s join public.commissions c on s.id = (c.shift->>'schedule_id')::uuid where c.id = t16.v('c1')), 'turno nocturno';
  raise notice 'OK 51d cambiar turno';
end $$;

-- 51e. Editar fechas de la comisión mueve el turno especial
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_update_commission_dates(t16.v('c1'), t16.hoy() + 10, t16.hoy() + 16, 'Se extiende dos días más');
reset role;
do $$
begin
  assert t16.ranges(t16.v('e1')) = 'N:-30..9 | E:10..16 | N:17..inf', t16.ranges(t16.v('e1'));
  raise notice 'OK 51e editar fechas reaplica el turno';
end $$;
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_update_commission_dates(t16.v('c1'), t16.hoy() + 11, t16.hoy() + 13, 'Se acorta la comisión');
reset role;
do $$
begin
  assert t16.ranges(t16.v('e1')) = 'N:-30..10 | E:11..13 | N:14..inf', t16.ranges(t16.v('e1'));
  raise notice 'OK 51e acortar fechas';
end $$;

-- 51f. Quitar el turno restaura el horario original y apaga el especial
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_clear_commission_shift(t16.v('c1'));
reset role;
do $$
begin
  assert t16.ranges(t16.v('e1')) = 'N:-30..inf', t16.ranges(t16.v('e1'));
  assert (select shift is null from public.commissions where id = t16.v('c1')), 'shift limpio';
  assert (select count(*) from public.schedules where is_special and active and company_id = t16.v('a')) = 0, 'especial apagado';
  raise notice 'OK 51f quitar turno restaura';
end $$;

-- 51g. Cancelar la comisión con turno también restaura
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_set_commission_shift(t16.v('c1'), '08:00', '17:00', 30, 10, array[1,2,3,4,5]::smallint[]);
select public.fn_cancel_commission(t16.v('c1'), 'Se cancela el viaje por clima');
reset role;
do $$
begin
  assert t16.ranges(t16.v('e1')) = 'N:-30..inf', t16.ranges(t16.v('e1'));
  assert (select count(*) from public.schedules where is_special and active and company_id = t16.v('a')) = 0, 'especial apagado';
  raise notice 'OK 51g cancelar restaura';
end $$;
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
do $$
begin
  begin
    perform public.fn_set_commission_shift(t16.v('c1'), '08:00', '17:00', 30, 10, array[1,2,3,4,5]::smallint[]);
    assert false, 'No se edita una comisión cancelada';
  exception when sqlstate '22023' then assert sqlerrm = 'commission_cancelled', sqlerrm; end;
  begin
    perform public.fn_clear_commission_shift(t16.v('c1'));
    assert false, 'No se edita una comisión cancelada';
  exception when sqlstate '22023' then assert sqlerrm = 'commission_cancelled', sqlerrm; end;
  raise notice 'OK 51g comisión cancelada no se edita';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 51h. Colaborador sin horario: solo el turno especial, y al quitarlo no queda nada
-- ---------------------------------------------------------------------
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_set_commission_shift(t16.v('c2'), '08:00', '17:00', 30, 10, array[1,2,3,4,5]::smallint[]);
reset role;
do $$ begin assert t16.ranges(t16.v('e2')) = 'E:10..13', t16.ranges(t16.v('e2')); end $$;
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_clear_commission_shift(t16.v('c2'));
reset role;
do $$
begin
  assert t16.ranges(t16.v('e2')) = '-', t16.ranges(t16.v('e2'));
  raise notice 'OK 51h sin horario previo';
end $$;

-- 51i. Asignación corta dentro de la comisión: se quita y se restaura con el mismo id
select set_config('t16.e3a', (select id::text from public.employee_schedules where employee_id = t16.v('e3')), false);
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_set_commission_shift(t16.v('c3'), '08:00', '17:00', 30, 10, array[1,2,3,4,5]::smallint[]);
reset role;
do $$ begin assert t16.ranges(t16.v('e3')) = 'E:10..14', t16.ranges(t16.v('e3')); end $$;
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_clear_commission_shift(t16.v('c3'));
reset role;
do $$
begin
  assert t16.ranges(t16.v('e3')) = 'N:11..12', t16.ranges(t16.v('e3'));
  assert exists (select 1 from public.employee_schedules where id = t16.v('e3a')), 'mismo id restaurado';
  raise notice 'OK 51i asignación contenida';
end $$;

-- 51j. Asignación que empieza dentro de la comisión y sigue abierta: se recorta al inicio
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_set_commission_shift(t16.v('c4'), '08:00', '17:00', 30, 10, array[1,2,3,4,5]::smallint[]);
reset role;
do $$ begin assert t16.ranges(t16.v('e4')) = 'E:10..14 | N:15..inf', t16.ranges(t16.v('e4')); end $$;
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_clear_commission_shift(t16.v('c4'));
reset role;
do $$
begin
  assert t16.ranges(t16.v('e4')) = 'N:12..inf', t16.ranges(t16.v('e4'));
  raise notice 'OK 51j asignación abierta que empieza dentro';
end $$;

-- 51k. Horario original desactivado: error claro y no queda nada a medias
select set_config('t16.nb', (select count(*)::text from public.schedules where company_id = t16.v('a')), false);
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
do $$
begin
  begin
    perform public.fn_set_commission_shift(t16.v('c5'), '08:00', '17:00', 30, 10, array[1,2,3,4,5]::smallint[]);
    assert false, 'Con el horario original desactivado no se puede recortar';
  exception when sqlstate '22023' then assert sqlerrm = 'original_schedule_inactive', sqlerrm; end;
end $$;
reset role;
do $$
begin
  assert t16.ranges(t16.v('e5')) = 'N:-30..inf', t16.ranges(t16.v('e5'));
  assert (select shift is null from public.commissions where id = t16.v('c5')), 'sin turno guardado';
  assert (select count(*) from public.schedules where company_id = t16.v('a')) = current_setting('t16.nb')::int, 'no se creó ningún horario';
  raise notice 'OK 51k horario original inactivo';
end $$;

-- ---------------------------------------------------------------------
-- 51l. Comisión en curso: el turno rige desde hoy; los días pasados conservan su horario
-- ---------------------------------------------------------------------
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_set_commission_shift(t16.v('c6'), '08:00', '17:00', 30, 10, array[1,2,3,4,5]::smallint[]);
reset role;
do $$ begin assert t16.ranges(t16.v('e6')) = 'N:-30..-1 | E:0..3 | N:4..inf', t16.ranges(t16.v('e6')); end $$;
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_update_commission_dates(t16.v('c6'), t16.hoy() - 2, t16.hoy() + 5, 'Se extiende dos días más');
reset role;
do $$ begin assert t16.ranges(t16.v('e6')) = 'N:-30..-1 | E:0..5 | N:6..inf', t16.ranges(t16.v('e6')); end $$;
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_clear_commission_shift(t16.v('c6'));
reset role;
do $$
begin
  assert t16.ranges(t16.v('e6')) = 'N:-30..inf', t16.ranges(t16.v('e6'));
  raise notice 'OK 51l comisión en curso';
end $$;

-- 51m. Comisión terminada: no se edita
update public.commissions set starts_on = t16.hoy() - 5, ends_on = t16.hoy() - 1 where id = t16.v('c2');
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
do $$
begin
  begin
    perform public.fn_set_commission_shift(t16.v('c2'), '08:00', '17:00', 30, 10, array[1,2,3,4,5]::smallint[]);
    assert false, 'No se edita una comisión terminada';
  exception when sqlstate '22023' then assert sqlerrm = 'commission_finished', sqlerrm; end;
  raise notice 'OK 51m comisión terminada';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 51n. Permisos de ejecución
-- ---------------------------------------------------------------------
set role anon;
do $$
begin
  begin
    perform public.fn_set_commission_shift(t16.v('c1'), '08:00', '17:00', 30, 10, array[1]::smallint[]);
    assert false, 'anon no ejecuta';
  exception when insufficient_privilege then null; end;
  begin
    perform public.fn_clear_commission_shift(t16.v('c1'));
    assert false, 'anon no ejecuta';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select t16.login('a1600000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare v_c public.commissions%rowtype;
begin
  select * into v_c from public.commissions where id = t16.v('c3');
  begin
    perform public.app_commission_shift_apply(v_c, t16.v('norm'), t16.hoy());
    assert false, 'los auxiliares internos no son ejecutables';
  exception when insufficient_privilege then null; end;
  begin
    perform public.app_commission_shift_revert(v_c);
    assert false, 'los auxiliares internos no son ejecutables';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 51n permisos de ejecución';
end $$;
reset role;
