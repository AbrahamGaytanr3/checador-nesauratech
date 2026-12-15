-- =====================================================================
-- Caso 53: asignaciones de horario con días de la semana distintos a la vez
-- (p. ej. L–V con un horario y S–D con otro) y rechazo cuando fechas Y días se cruzan.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t18;
create function t18.v(k text) returns uuid language sql as $$
  select current_setting('t18.' || k)::uuid; $$;

insert into auth.users (id, email) values
 ('a1800000-0000-0000-0000-000000000001','admin@a18.mx');

select set_config('request.jwt.claim.sub', 'a1800000-0000-0000-0000-000000000001', false);
set role authenticated;
select set_config('t18.a', public.fn_create_company('Empresa A18', 'S1', 'America/Mexico_City')::text, false);
reset role;
select set_config('t18.s1', (select id::text from public.branches where company_id = t18.v('a')), false);

insert into public.employees (company_id, branch_id, employee_code, full_name) values
 (t18.v('a'), t18.v('s1'), 'D-01', 'Colab uno'),
 (t18.v('a'), t18.v('s1'), 'D-02', 'Colab dos');
select set_config('t18.e1', (select id::text from public.employees where employee_code='D-01' and company_id=t18.v('a')), false);
select set_config('t18.e2', (select id::text from public.employees where employee_code='D-02' and company_id=t18.v('a')), false);

insert into public.schedules (company_id, branch_id, name, start_time, end_time, days_of_week) values
 (t18.v('a'), t18.v('s1'), 'Semana',    '09:00', '18:00', '{1,2,3,4,5}'),
 (t18.v('a'), t18.v('s1'), 'Fin',       '10:00', '14:00', '{6,7}'),
 (t18.v('a'), t18.v('s1'), 'Viernes',   '08:00', '12:00', '{5,6}'),
 (t18.v('a'), t18.v('s1'), 'Todos',     '09:00', '17:00', '{1,2,3,4,5,6,7}');
select set_config('t18.sem', (select id::text from public.schedules where name='Semana'  and company_id=t18.v('a')), false);
select set_config('t18.fin', (select id::text from public.schedules where name='Fin'     and company_id=t18.v('a')), false);
select set_config('t18.vie', (select id::text from public.schedules where name='Viernes' and company_id=t18.v('a')), false);
select set_config('t18.tod', (select id::text from public.schedules where name='Todos'   and company_id=t18.v('a')), false);

-- 53a. L–V y S–D vigentes a la vez para el mismo colaborador: permitido.
do $$
begin
  insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
    values (t18.v('a'), t18.v('e1'), t18.v('sem'), date '2026-12-01');
  insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
    values (t18.v('a'), t18.v('e1'), t18.v('fin'), date '2026-12-01');
  assert (select count(*) from public.employee_schedules where employee_id = t18.v('e1')) = 2, 'dos asignaciones';
  raise notice 'OK 53a L-V y S-D a la vez';
end $$;

-- 53b. Un tercer horario que comparte el sábado con el de fin de semana: rechazado (23P01).
do $$
declare v_state text;
begin
  begin
    insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
      values (t18.v('a'), t18.v('e1'), t18.v('vie'), date '2026-12-10');
    assert false, 'debió rechazar el cruce de sábado';
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    assert v_state = '23P01', 'errcode 23P01, fue ' || v_state;
  end;
  raise notice 'OK 53b cruce de días rechazado';
end $$;

-- 53c. Un horario de siete días choca con cualquiera de los dos vigentes.
do $$
declare v_state text;
begin
  begin
    insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
      values (t18.v('a'), t18.v('e1'), t18.v('tod'), date '2026-12-20');
    assert false, 'debió rechazar';
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    assert v_state = '23P01', 'errcode 23P01';
  end;
  raise notice 'OK 53c horario de 7 días choca';
end $$;

-- 53d. Fechas que no se cruzan: permitido aunque compartan días (cambio de horario normal).
do $$
begin
  update public.employee_schedules set effective_to = date '2026-12-31'
    where employee_id = t18.v('e1') and schedule_id = t18.v('sem');
  update public.employee_schedules set effective_to = date '2026-12-31'
    where employee_id = t18.v('e1') and schedule_id = t18.v('fin');
  insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
    values (t18.v('a'), t18.v('e1'), t18.v('tod'), date '2027-01-01');
  raise notice 'OK 53d fechas contiguas sin cruce';
end $$;

-- 53e. Otro colaborador no se ve afectado.
do $$
begin
  insert into public.employee_schedules (company_id, employee_id, schedule_id, effective_from)
    values (t18.v('a'), t18.v('e2'), t18.v('tod'), date '2026-12-01');
  raise notice 'OK 53e otro colaborador independiente';
end $$;

-- 53f. Cambiar los días de un horario asignado para que cruce con otro vigente: rechazado.
do $$
declare v_state text;
begin
  begin
    update public.schedules set days_of_week = '{5,6,7}' where id = t18.v('sem');
    assert false, 'debió rechazar el cambio de días';
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    assert v_state = '23P01', 'errcode 23P01';
  end;
  -- Un cambio de días sin cruce sí se permite.
  update public.schedules set days_of_week = '{1,2,3,4,5}' where id = t18.v('sem');
  raise notice 'OK 53f cambio de días del horario valida cruces';
end $$;

-- 53g. El día elige el horario correcto (misma consulta que usa el registro de entrada).
do $$
declare v_lun text; v_sab text;
begin
  select s.name into v_lun
    from public.employee_schedules es join public.schedules s on s.id = es.schedule_id and s.active
   where es.employee_id = t18.v('e1') and es.effective_from <= date '2026-12-14'
     and (es.effective_to is null or es.effective_to >= date '2026-12-14')
     and extract(isodow from date '2026-12-14')::smallint = any (s.days_of_week)
   order by es.effective_from desc limit 1;
  select s.name into v_sab
    from public.employee_schedules es join public.schedules s on s.id = es.schedule_id and s.active
   where es.employee_id = t18.v('e1') and es.effective_from <= date '2026-12-19'
     and (es.effective_to is null or es.effective_to >= date '2026-12-19')
     and extract(isodow from date '2026-12-19')::smallint = any (s.days_of_week)
   order by es.effective_from desc limit 1;
  assert v_lun = 'Semana', 'lunes → Semana, fue ' || coalesce(v_lun, 'null');
  assert v_sab = 'Fin', 'sábado → Fin, fue ' || coalesce(v_sab, 'null');
  raise notice 'OK 53g cada día usa su horario';
end $$;
