-- =====================================================================
-- Caso 37: matriz de acceso automatizada (etapa 7). Para cada rol y CADA tabla
-- de public (descubiertas dinámicamente, así una tabla nueva queda cubierta):
--   · lectura de filas de la otra empresa = 0
--   · UPDATE/DELETE sobre filas de la otra empresa = 0 filas (o permiso denegado)
--   · anon sin acceso
-- Y alcance dentro de la empresa: supervisor de P1 no ve P2; colaborador solo lo suyo.
-- Roles: admin P, supervisor P1, colaborador P1, admin Q.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t8;
create function t8.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t8.v(k text) returns uuid language sql as $$
  select current_setting('t8.' || k)::uuid; $$;
grant usage on schema t8 to authenticated, anon;
grant execute on all functions in schema t8 to authenticated, anon;

insert into auth.users (id, email) values
 ('88000000-0000-0000-0000-000000000001','admin@empresa-p.mx'),
 ('88000000-0000-0000-0000-000000000002','super@empresa-p.mx'),
 ('88000000-0000-0000-0000-000000000003','colab1@empresa-p.mx'),
 ('88000000-0000-0000-0000-000000000004','colab2@empresa-p.mx'),
 ('88000000-0000-0000-0000-000000000005','admin@empresa-q.mx'),
 ('88000000-0000-0000-0000-000000000006','colabq@empresa-q.mx');

select t8.login('88000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t8.p', public.fn_create_company('Empresa P', 'P1', 'America/Mexico_City')::text, false);
insert into public.branches (company_id, name) values (t8.v('p'), 'P2');
reset role;
select t8.login('88000000-0000-0000-0000-000000000005');
set role authenticated;
select set_config('t8.q', public.fn_create_company('Empresa Q', 'Q1', 'America/Mexico_City')::text, false);
reset role;

select set_config('t8.p1', (select id::text from public.branches where company_id = t8.v('p') and name = 'P1'), false);
select set_config('t8.p2', (select id::text from public.branches where company_id = t8.v('p') and name = 'P2'), false);
select set_config('t8.q1', (select id::text from public.branches where company_id = t8.v('q') and name = 'Q1'), false);

update public.profiles set company_id = t8.v('p')
 where id in ('88000000-0000-0000-0000-000000000002','88000000-0000-0000-0000-000000000003','88000000-0000-0000-0000-000000000004');
update public.profiles set company_id = t8.v('q') where id = '88000000-0000-0000-0000-000000000006';
insert into public.user_roles (company_id, user_id, role, branch_id) values
 (t8.v('p'), '88000000-0000-0000-0000-000000000002', 'supervisor', t8.v('p1')),
 (t8.v('p'), '88000000-0000-0000-0000-000000000003', 'collaborator', null),
 (t8.v('p'), '88000000-0000-0000-0000-000000000004', 'collaborator', null),
 (t8.v('q'), '88000000-0000-0000-0000-000000000006', 'collaborator', null);
insert into public.employees (company_id, branch_id, user_id, employee_code, full_name) values
 (t8.v('p'), t8.v('p1'), '88000000-0000-0000-0000-000000000003', 'P-001', 'Colab P1'),
 (t8.v('p'), t8.v('p2'), '88000000-0000-0000-0000-000000000004', 'P-002', 'Colab P2'),
 (t8.v('q'), t8.v('q1'), '88000000-0000-0000-0000-000000000006', 'Q-001', 'Colab Q1');
select set_config('t8.e1', (select id::text from public.employees where employee_code = 'P-001'), false);
select set_config('t8.e2', (select id::text from public.employees where employee_code = 'P-002'), false);
select set_config('t8.eq', (select id::text from public.employees where employee_code = 'Q-001'), false);

-- Semilla en TODAS las empresas para que la matriz no sea vacía
insert into public.geofences (company_id, branch_id, center_lat, center_lng, radius_m) values
 (t8.v('p'), t8.v('p1'), 21.019, -101.2574, 100), (t8.v('p'), t8.v('p2'), 21.019, -101.2574, 100),
 (t8.v('q'), t8.v('q1'), 21.019, -101.2574, 100);
insert into public.schedules (company_id, name, start_time, end_time) values
 (t8.v('p'), 'Turno P', '08:00', '16:00'), (t8.v('q'), 'Turno Q', '08:00', '16:00');
insert into public.attendance_events (company_id, branch_id, employee_id, event_type, timezone, method) values
 (t8.v('p'), t8.v('p1'), t8.v('e1'), 'check_in', 'America/Mexico_City', 'gps'),
 (t8.v('p'), t8.v('p2'), t8.v('e2'), 'check_in', 'America/Mexico_City', 'gps'),
 (t8.v('q'), t8.v('q1'), t8.v('eq'), 'check_in', 'America/Mexico_City', 'gps');
insert into public.incidents (company_id, employee_id, type, detail) values
 (t8.v('p'), t8.v('e1'), 'late', 'P1'), (t8.v('p'), t8.v('e2'), 'late', 'P2'), (t8.v('q'), t8.v('eq'), 'late', 'Q');
-- QR y intentos rechazados mediante las funciones reales
select t8.login('88000000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_issue_qr(t8.v('p1'));
reset role;
select t8.login('88000000-0000-0000-0000-000000000005');
set role authenticated;
select public.fn_issue_qr(t8.v('q1'));
reset role;
select t8.login('88000000-0000-0000-0000-000000000006');
set role authenticated;
select public.fn_register_attendance('check_in', gen_random_uuid(), null, null, null);   -- gps_required → intento registrado
reset role;

create function t8.owner_col(t text) returns text language sql as $$
  select case when t = 'companies' then 'id' else 'company_id' end; $$;

-- La semilla debe existir en las tablas centrales (si no, la matriz sería vacía)
do $$
declare t text;
begin
  foreach t in array array['companies','branches','profiles','user_roles','employees','schedules','geofences',
                           'attendance_events','incidents','qr_tokens'] loop
    assert (select count(*) from information_schema.columns where table_schema='public' and table_name=t) > 0, 'Falta la tabla ' || t;
    declare n_p int; n_q int;
    begin
      execute format('select count(*) from public.%I where %I = $1', t, t8.owner_col(t)) into n_p using t8.v('p');
      execute format('select count(*) from public.%I where %I = $1', t, t8.owner_col(t)) into n_q using t8.v('q');
      assert n_p > 0 and n_q > 0, format('Semilla vacía en %s (P=%s, Q=%s)', t, n_p, n_q);
    end;
  end loop;
end $$;

-- Matriz principal (como usuarios autenticados, con RLS)
set role authenticated;
do $$
declare
  r record; t text; u text; foreign_co uuid; n bigint; cross_total int := 0; cells int := 0;
begin
  for r in
    select * from (values
      ('admin P',       '88000000-0000-0000-0000-000000000001', 'q'),
      ('supervisor P1', '88000000-0000-0000-0000-000000000002', 'q'),
      ('colaborador P1','88000000-0000-0000-0000-000000000003', 'q'),
      ('admin Q',       '88000000-0000-0000-0000-000000000005', 'p')
    ) as x(role_name, uid, other)
  loop
    perform t8.login(r.uid);
    foreign_co := t8.v(r.other);
    for t in select table_name from information_schema.tables
              where table_schema = 'public' and table_type = 'BASE TABLE' order by 1 loop
      cells := cells + 1;
      -- lectura
      begin
        execute format('select count(*) from public.%I where %I = $1', t, t8.owner_col(t)) into n using foreign_co;
      exception when insufficient_privilege then n := 0; end;
      if n <> 0 then
        cross_total := cross_total + 1;
        raise warning 'ACCESO CRUZADO lectura: % lee % filas de % de otra empresa', r.role_name, n, t;
      end if;
      -- UPDATE
      begin
        execute format('update public.%I set %I = %I where %I = $1', t, t8.owner_col(t), t8.owner_col(t), t8.owner_col(t))
          using foreign_co;
        get diagnostics n = row_count;
      exception when others then n := 0; end;
      if n <> 0 then
        cross_total := cross_total + 1;
        raise warning 'ACCESO CRUZADO update: % modificó % filas de %', r.role_name, n, t;
      end if;
      -- DELETE
      begin
        execute format('delete from public.%I where %I = $1', t, t8.owner_col(t)) using foreign_co;
        get diagnostics n = row_count;
      exception when others then n := 0; end;
      if n <> 0 then
        cross_total := cross_total + 1;
        raise warning 'ACCESO CRUZADO delete: % borró % filas de %', r.role_name, n, t;
      end if;
    end loop;
  end loop;
  assert cross_total = 0, 'Accesos cruzados detectados: ' || cross_total;
  raise notice 'OK 37a matriz de acceso: % combinaciones rol×tabla, 0 accesos cruzados', cells;
end $$;
reset role;

-- 37b: alcance dentro de la empresa
select t8.login('88000000-0000-0000-0000-000000000002');
set role authenticated;
do $$ begin
  assert (select count(*) from public.employees where branch_id = t8.v('p2')) = 0, 'Supervisor P1 ve personal de P2';
  assert (select count(*) from public.attendance_events where branch_id = t8.v('p2')) = 0, 'Supervisor P1 ve eventos de P2';
  assert (select count(*) from public.incidents where employee_id = t8.v('e2')) = 0, 'Supervisor P1 ve incidencias de P2';
  assert (select count(*) from public.employees where branch_id = t8.v('p1')) = 1, 'Supervisor P1 no ve a su gente';
  assert (select count(*) from public.fn_attendance_report(current_date - 1, current_date + 1, t8.v('p2'))) = 0, 'Reporte de P2 para supervisor P1';
  begin
    perform public.fn_correct_attendance('add', 'Intento fuera de alcance de sucursal', null, t8.v('e2'), 'check_out', now());
    assert false, 'Supervisor P1 corrigió asistencia de P2';
  exception when others then
    if sqlerrm like 'Supervisor P1%' then raise; end if;
  end;
  begin
    perform public.fn_issue_qr(t8.v('p2'));
    assert false, 'Supervisor P1 emitió QR de P2';
  exception when others then
    if sqlerrm like 'Supervisor P1%' then raise; end if;
  end;
  raise notice 'OK 37b supervisor limitado a su sucursal (lectura, corrección, QR, reportes)';
end $$;
reset role;

select t8.login('88000000-0000-0000-0000-000000000003');
set role authenticated;
do $$ begin
  assert (select count(*) from public.employees) = 1, 'Colaborador ve a otros colaboradores';
  assert (select count(*) from public.attendance_events) = 1, 'Colaborador ve eventos ajenos';
  assert (select count(*) from public.qr_tokens) = 0, 'Colaborador ve QR';
  assert (select count(*) from public.audit_logs) = 0, 'Colaborador ve bitácora';
  assert (select count(*) from public.fn_attendance_report(current_date - 1, current_date + 1, null)) <= 1, 'Reporte ajeno a colaborador';
  begin
    insert into public.attendance_events (company_id, branch_id, employee_id, event_type, timezone, method)
    values (t8.v('p'), t8.v('p1'), t8.v('e1'), 'check_out', 'America/Mexico_City', 'gps');
    assert false, 'Colaborador insertó eventos directamente';
  exception when insufficient_privilege or others then
    if sqlerrm like 'Colaborador%' then raise; end if;
  end;
  begin
    update public.user_roles set role = 'admin' where user_id = '88000000-0000-0000-0000-000000000003';
    assert (select count(*) from public.user_roles where role = 'admin' and user_id = '88000000-0000-0000-0000-000000000003') = 0,
      'Colaborador se hizo administrador';
  exception when others then
    if sqlerrm like 'Colaborador%' then raise; end if;
  end;
  raise notice 'OK 37c colaborador solo ve lo suyo y no puede escalar privilegios';
end $$;
reset role;

-- 37d: anon sin acceso a ninguna tabla
set role anon;
do $$
declare t text; n bigint; leaked int := 0;
begin
  for t in select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' loop
    begin
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then leaked := leaked + 1; raise warning 'anon lee % filas de %', n, t; end if;
    exception when insufficient_privilege then null; end;
  end loop;
  assert leaked = 0, 'anon accede a tablas: ' || leaked;
  raise notice 'OK 37d anon sin acceso a ninguna tabla de public';
end $$;
reset role;
