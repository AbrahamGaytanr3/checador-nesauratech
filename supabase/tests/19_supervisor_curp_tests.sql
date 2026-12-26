-- =====================================================================
-- Caso 53: el supervisor VE la CURP de sus colaboradores, sin poder editar ni borrar.
-- Cubre: alcance por sucursal, otra sucursal, otra empresa, colaborador simple, y escritura bloqueada.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t19;
create function t19.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
grant usage on schema t19 to authenticated, anon;
grant execute on all functions in schema t19 to authenticated, anon;

insert into auth.users (id, email) values
 ('a1900000-0000-0000-0000-000000000001','admin@a19.mx'),
 ('a1900000-0000-0000-0000-000000000002','sup1@a19.mx'),
 ('a1900000-0000-0000-0000-000000000003','colab@a19.mx'),
 ('a1900000-0000-0000-0000-000000000004','supall@a19.mx'),
 ('a1900000-0000-0000-0000-000000000005','otro@b19.mx');
insert into public.companies (id, name) values
 ('c1900000-0000-0000-0000-000000000001','Empresa 19'),
 ('c1900000-0000-0000-0000-000000000002','Empresa B19');
insert into public.branches (id, company_id, name, timezone) values
 ('b1900000-0000-0000-0000-000000000001','c1900000-0000-0000-0000-000000000001','S1','America/Mexico_City'),
 ('b1900000-0000-0000-0000-000000000002','c1900000-0000-0000-0000-000000000001','S2','America/Mexico_City'),
 ('b1900000-0000-0000-0000-000000000003','c1900000-0000-0000-0000-000000000002','SB','America/Mexico_City');
update public.profiles set company_id = 'c1900000-0000-0000-0000-000000000001'
 where id in ('a1900000-0000-0000-0000-000000000001','a1900000-0000-0000-0000-000000000002',
              'a1900000-0000-0000-0000-000000000003','a1900000-0000-0000-0000-000000000004');
update public.profiles set company_id = 'c1900000-0000-0000-0000-000000000002'
 where id = 'a1900000-0000-0000-0000-000000000005';
insert into public.user_roles (user_id, company_id, role, branch_id) values
 ('a1900000-0000-0000-0000-000000000001','c1900000-0000-0000-0000-000000000001','admin',null),
 ('a1900000-0000-0000-0000-000000000002','c1900000-0000-0000-0000-000000000001','supervisor','b1900000-0000-0000-0000-000000000001'),
 ('a1900000-0000-0000-0000-000000000003','c1900000-0000-0000-0000-000000000001','collaborator',null),
 ('a1900000-0000-0000-0000-000000000004','c1900000-0000-0000-0000-000000000001','supervisor',null),
 ('a1900000-0000-0000-0000-000000000005','c1900000-0000-0000-0000-000000000002','admin',null);
insert into public.employees (id, company_id, branch_id, employee_code, full_name, curp, job_title, user_id) values
 ('e1900000-0000-0000-0000-000000000001','c1900000-0000-0000-0000-000000000001','b1900000-0000-0000-0000-000000000001','E1','Ana Uno','LOPA900101MGTPRN09','Cajera',null),
 ('e1900000-0000-0000-0000-000000000002','c1900000-0000-0000-0000-000000000001','b1900000-0000-0000-0000-000000000002','E2','Beto Dos','RAMB850505HGTMRT08','Chofer','a1900000-0000-0000-0000-000000000003'),
 ('e1900000-0000-0000-0000-000000000003','c1900000-0000-0000-0000-000000000002','b1900000-0000-0000-0000-000000000003','EB','Carla B','GOMC920202MGTMRL07','Admin',null);

insert into public.attendance_events (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method) values
 ('c1900000-0000-0000-0000-000000000001','b1900000-0000-0000-0000-000000000001','e1900000-0000-0000-0000-000000000001','check_in', now() - interval '1 day','America/Mexico_City','gps'),
 ('c1900000-0000-0000-0000-000000000001','b1900000-0000-0000-0000-000000000002','e1900000-0000-0000-0000-000000000002','check_in', now() - interval '1 day','America/Mexico_City','gps');

set role authenticated;
do $$
declare n int; j jsonb;
begin
  -- Supervisor de S1: ve a su colaborador, no al de S2 ni al de otra empresa.
  perform t19.login('a1900000-0000-0000-0000-000000000002');
  assert public.fn_employee_curp('e1900000-0000-0000-0000-000000000001') = 'LOPA900101MGTPRN09', 'FALLA 53.1: el supervisor no ve la CURP de su colaborador';
  assert public.fn_employee_curp('e1900000-0000-0000-0000-000000000002') is null, 'FALLA 53.2: ve la CURP de otra sucursal';
  assert public.fn_employee_curp('e1900000-0000-0000-0000-000000000003') is null, 'FALLA 53.3: ve la CURP de otra empresa';
  -- La lectura directa de la columna sigue bloqueada, también para el supervisor.
  begin
    execute 'select curp from public.employees limit 1';
    raise exception 'FALLA 53.4: la columna curp se pudo leer directo';
  exception when insufficient_privilege then null; end;
  -- Solo ver: ni editar ni borrar.
  update public.employees set full_name = 'X', curp = 'LOPA900101MGTPRN09' where id = 'e1900000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 0, 'FALLA 53.5: el supervisor pudo editar al colaborador';
  begin
    delete from public.employees where id = 'e1900000-0000-0000-0000-000000000001';
    get diagnostics n = row_count;
    assert n = 0, 'FALLA 53.6: el supervisor pudo borrar al colaborador';
  exception when insufficient_privilege then null; end;

  -- Reporte oficial del supervisor: solo su alcance, con CURP y sin el aviso anterior.
  j := public.fn_jornada_export(current_date - 3, current_date);
  assert jsonb_array_length(j->'trabajadores') = 1, 'FALLA 53.12: el reporte del supervisor sale de su alcance: ' || (j->'trabajadores')::text;
  assert j->'trabajadores'->0->>'curp' = 'LOPA900101MGTPRN09', 'FALLA 53.13: el reporte del supervisor no trae la CURP';
  assert (j->'advertencias')::text not like '%CURP%', 'FALLA 53.14: aviso de CURP indebido: ' || (j->'advertencias')::text;

  -- Supervisor de toda la empresa: ve a los dos, no a la otra empresa.
  perform t19.login('a1900000-0000-0000-0000-000000000004');
  assert public.fn_employee_curp('e1900000-0000-0000-0000-000000000001') is not null
     and public.fn_employee_curp('e1900000-0000-0000-0000-000000000002') is not null, 'FALLA 53.7: supervisor general sin acceso';
  assert public.fn_employee_curp('e1900000-0000-0000-0000-000000000003') is null, 'FALLA 53.8: ve otra empresa';

  -- Colaborador simple: solo la suya.
  perform t19.login('a1900000-0000-0000-0000-000000000003');
  assert public.fn_employee_curp('e1900000-0000-0000-0000-000000000002') is not null, 'FALLA 53.9: no ve su propia CURP';
  assert public.fn_employee_curp('e1900000-0000-0000-0000-000000000001') is null, 'FALLA 53.10: ve la CURP de otra persona';

  -- Admin de otra empresa: nada de esta.
  perform t19.login('a1900000-0000-0000-0000-000000000005');
  assert public.fn_employee_curp('e1900000-0000-0000-0000-000000000001') is null, 'FALLA 53.11: otra empresa ve la CURP';
end $$;
reset role;
select 'OK caso 53: supervisor ve la CURP, solo lectura' as resultado;
