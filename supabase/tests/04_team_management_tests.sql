-- =====================================================================
-- Casos 19–24: invitaciones, roles, último administrador, aislamiento (etapa 4B).
-- Usuarios propios (prefijo c/d) para no depender de 01.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t4;
create function t4.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t4.v(k text) returns uuid language sql as $$
  select current_setting('t4.' || k)::uuid; $$;
grant usage on schema t4 to authenticated;
grant execute on all functions in schema t4 to authenticated;

-- c..01 admin C | c..02 invitado nuevo | c..03 cuenta ya usada sin empresa | d..01 admin D
insert into auth.users (id, email, invited_at, email_confirmed_at, last_sign_in_at) values
 ('c0000000-0000-0000-0000-000000000001','admin@empresa-c.mx', null, now(), now()),
 ('c0000000-0000-0000-0000-000000000002','nuevo@empresa-c.mx', now(), null, null),
 ('c0000000-0000-0000-0000-000000000003','usada@correo.mx',    null, now(), now()),
 ('c0000000-0000-0000-0000-000000000004','sup@empresa-c.mx',   now(), null, null),
 ('d0000000-0000-0000-0000-000000000001','admin@empresa-d.mx', null, now(), now());

select t4.login('c0000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t4.company_c', public.fn_create_company('Empresa C', 'C1')::text, false);
reset role;
select t4.login('d0000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t4.company_d', public.fn_create_company('Empresa D', 'D1')::text, false);
reset role;
select set_config('t4.branch_c1', (select id::text from public.branches where company_id = t4.v('company_c')), false);

-- Admin C da de alta colaboradores (vía RLS) y una segunda sucursal
select t4.login('c0000000-0000-0000-0000-000000000001');
set role authenticated;
insert into public.branches (company_id, name) values (t4.v('company_c'), 'C2');
insert into public.employees (company_id, branch_id, employee_code, full_name, email) values
  (t4.v('company_c'), t4.v('branch_c1'), 'C-001', 'Nuevo', 'Nuevo@Empresa-C.mx'),
  (t4.v('company_c'), t4.v('branch_c1'), 'C-002', 'Usada', 'usada@correo.mx'),
  (t4.v('company_c'), (select id from public.branches where name = 'C2'), 'C-003', 'Sup', 'sup@empresa-c.mx');
reset role;
select set_config('t4.emp_nuevo', (select id::text from public.employees where employee_code = 'C-001'), false);
select set_config('t4.emp_usada', (select id::text from public.employees where employee_code = 'C-002'), false);
select set_config('t4.emp_sup',   (select id::text from public.employees where employee_code = 'C-003'), false);
select set_config('t4.branch_c2', (select id::text from public.branches where name = 'C2'), false);

-- 19: el admin D no puede vincular ni cambiar roles de personal de C, aunque envíe IDs válidos
select t4.login('d0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin
  begin
    perform public.fn_link_invited_user('c0000000-0000-0000-0000-000000000002', t4.v('emp_nuevo'));
    assert false, 'Admin D vinculó personal de C';
  exception when insufficient_privilege then null; end;
  begin
    perform public.fn_set_member_role(t4.v('emp_nuevo'), 'admin');
    assert false, 'Admin D cambió rol en C';
  exception when insufficient_privilege then null; end;
  update public.employees set full_name = 'hack' where id = t4.v('emp_nuevo');
  assert (select count(*) from public.employees where id = t4.v('emp_nuevo')) = 0, 'Admin D ve personal de C';
  assert (select count(*) from public.fn_team_account_status()) = 0, 'Admin D ve estados de C';
  raise notice 'OK 19 admin de otra empresa no puede invitar ni editar personal ajeno';
end $$;
reset role;
do $$ begin
  assert (select full_name from public.employees where id = t4.v('emp_nuevo')) = 'Nuevo', 'Admin D editó personal de C';
end $$;

-- 20: vinculación de una cuenta recién invitada (correo sin distinguir mayúsculas)
select t4.login('c0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare v_status text;
begin
  select account_status into v_status from public.fn_team_account_status() where employee_id = t4.v('emp_nuevo');
  assert v_status = 'no_account', 'estado inicial: ' || v_status;

  begin
    perform public.fn_link_invited_user('c0000000-0000-0000-0000-000000000004', t4.v('emp_nuevo'));
    assert false, 'Vinculó con correo distinto';
  exception when invalid_parameter_value then null; end;

  begin
    perform public.fn_link_invited_user('c0000000-0000-0000-0000-000000000003', t4.v('emp_usada'));
    assert false, 'Vinculó una cuenta ya usada (secuestro de cuenta)';
  exception when unique_violation then null; end;

  perform public.fn_link_invited_user('c0000000-0000-0000-0000-000000000002', t4.v('emp_nuevo'));
  select account_status into v_status from public.fn_team_account_status() where employee_id = t4.v('emp_nuevo');
  assert v_status = 'invited', 'estado tras invitar: ' || v_status;
  raise notice 'OK 20 vincula solo cuentas recién invitadas con el mismo correo';
end $$;
reset role;
do $$ begin
  assert (select company_id from public.profiles where id = 'c0000000-0000-0000-0000-000000000002') = t4.v('company_c'), 'Perfil sin empresa';
  assert exists (select 1 from public.user_roles where user_id = 'c0000000-0000-0000-0000-000000000002' and role = 'collaborator'), 'Sin rol colaborador';
  assert exists (select 1 from public.audit_logs where entity = 'employees' and action = 'update'
                 and actor_user_id = 'c0000000-0000-0000-0000-000000000001'
                 and after_data->>'user_id' = 'c0000000-0000-0000-0000-000000000002'), 'Auditoría sin actor correcto';
  assert exists (select 1 from public.audit_logs where entity = 'user_roles' and action = 'insert'
                 and actor_user_id = 'c0000000-0000-0000-0000-000000000001'), 'Rol sin auditoría';
end $$;

-- 21: supervisor con alcance a C2 solo ve colaboradores de C2
select t4.login('c0000000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_link_invited_user('c0000000-0000-0000-0000-000000000004', t4.v('emp_sup'), 'supervisor', t4.v('branch_c2'));
reset role;
select t4.login('c0000000-0000-0000-0000-000000000004');
set role authenticated;
do $$ begin
  assert (select count(*) from public.employees) = 1, 'Supervisor C2 ve personal fuera de C2';
  assert (select count(*) from public.employees where branch_id = t4.v('branch_c1')) = 0, 'Supervisor C2 ve C1';
  begin
    perform public.fn_set_member_role(t4.v('emp_nuevo'), 'admin');
    assert false, 'Supervisor cambió roles';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 21 supervisor limitado a su sucursal y sin gestión de roles';
end $$;
reset role;

-- 22: cambio de rol auditado
select t4.login('c0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin
  perform public.fn_set_member_role(t4.v('emp_nuevo'), 'supervisor', null);
  assert (select role from public.user_roles where user_id = 'c0000000-0000-0000-0000-000000000002') = 'supervisor', 'No cambió rol';
  begin
    perform public.fn_set_member_role(t4.v('emp_nuevo'), 'collaborator', t4.v('branch_c1'));
    assert false, 'Aceptó alcance para un no supervisor';
  exception when invalid_parameter_value then null; end;
  raise notice 'OK 22 cambio de rol y alcance validados';
end $$;
reset role;
do $$ begin
  assert exists (select 1 from public.audit_logs where entity = 'user_roles' and action = 'update'
                 and actor_user_id = 'c0000000-0000-0000-0000-000000000001'
                 and after_data->>'role' = 'supervisor'), 'Cambio de rol sin auditoría';
end $$;

-- 23: el último administrador no puede quitarse el rol ni darse de baja
insert into public.employees (company_id, branch_id, user_id, employee_code, full_name, email)
values (t4.v('company_c'), t4.v('branch_c1'), 'c0000000-0000-0000-0000-000000000001', 'C-000', 'Admin C', 'admin@empresa-c.mx');
select set_config('t4.emp_admin', (select id::text from public.employees where employee_code = 'C-000'), false);
select t4.login('c0000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin
  perform public.fn_set_member_role(t4.v('emp_admin'), 'admin');  -- admin → admin no falla
  begin
    perform public.fn_set_member_role(t4.v('emp_admin'), 'collaborator');
    assert false, 'El último admin se quitó el rol';
  exception when raise_exception then assert sqlerrm = 'last_admin', sqlerrm; end;
  begin
    update public.employees set status = 'inactive' where id = t4.v('emp_admin');
    assert false, 'Se dio de baja al último admin';
  exception when raise_exception then assert sqlerrm = 'last_admin', sqlerrm; end;
  begin
    delete from public.user_roles where user_id = 'c0000000-0000-0000-0000-000000000001';
    assert false, 'Borró el último rol admin';
  exception when raise_exception then assert sqlerrm = 'last_admin', sqlerrm; end;
  -- Con un segundo admin sí puede cambiarse
  perform public.fn_set_member_role(t4.v('emp_nuevo'), 'admin');
  perform public.fn_set_member_role(t4.v('emp_admin'), 'collaborator');
  raise notice 'OK 23 la empresa nunca se queda sin administrador activo';
end $$;
reset role;

-- 24: límite del plan
update public.subscriptions set max_employees = 2 where company_id = t4.v('company_c');
insert into auth.users (id, email, invited_at) values ('c0000000-0000-0000-0000-000000000005', 'extra@empresa-c.mx', now());
select t4.login('c0000000-0000-0000-0000-000000000002');  -- ahora es admin
set role authenticated;
insert into public.employees (company_id, branch_id, employee_code, full_name, email)
values (t4.v('company_c'), t4.v('branch_c1'), 'C-004', 'Extra', 'extra@empresa-c.mx');
do $$ begin
  begin
    perform public.fn_link_invited_user('c0000000-0000-0000-0000-000000000005',
      (select id from public.employees where employee_code = 'C-004'));
    assert false, 'Excedió el límite del plan';
  exception when raise_exception then
    assert sqlerrm = 'employee_limit_reached', sqlerrm;
  end;
  raise notice 'OK 24 límite de colaboradores del plan';
end $$;
reset role;

drop schema t4 cascade;
