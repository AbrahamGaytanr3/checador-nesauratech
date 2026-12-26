-- =====================================================================
-- Caso 47: admin y supervisor pueden registrarse como colaboradores (sin cambiar su rol).
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t12;
create function t12.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t12.v(k text) returns uuid language sql as $$
  select current_setting('t12.' || k)::uuid; $$;
grant usage on schema t12 to authenticated, anon;
grant execute on all functions in schema t12 to authenticated, anon;

insert into auth.users (id, email) values
 ('a1200000-0000-0000-0000-000000000001','admin@a12.mx'),
 ('a1200000-0000-0000-0000-000000000002','sup@a12.mx'),
 ('a1200000-0000-0000-0000-000000000003','colab@a12.mx'),
 ('b1200000-0000-0000-0000-000000000001','otro@b12.mx');

select t12.login('a1200000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t12.a', public.fn_create_company('Empresa A12', 'S1', 'America/Mexico_City')::text, false);
reset role;
select set_config('t12.s1', (select id::text from public.branches where company_id = t12.v('a')), false);
insert into public.branches (company_id, name, timezone) values (t12.v('a'), 'S2', 'America/Mexico_City');
select set_config('t12.s2', (select id::text from public.branches where company_id = t12.v('a') and name = 'S2'), false);

-- Supervisor limitado a S1 y un colaborador simple (cuentas ya en la empresa)
update public.profiles set company_id = t12.v('a'), full_name = 'Sup A12' where id = 'a1200000-0000-0000-0000-000000000002';
update public.profiles set company_id = t12.v('a'), full_name = 'Colab A12' where id = 'a1200000-0000-0000-0000-000000000003';
insert into public.user_roles (user_id, company_id, role, branch_id) values
 ('a1200000-0000-0000-0000-000000000002', t12.v('a'), 'supervisor', t12.v('s1')),
 ('a1200000-0000-0000-0000-000000000003', t12.v('a'), 'collaborator', null);

select t12.login('a1200000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare
  v uuid;
  e record;
begin
  -- Con dos sucursales el admin debe elegir
  begin
    perform public.fn_register_self_as_employee('ADM-1');
    assert false, 'Debió pedir sucursal';
  exception when others then
    assert sqlerrm = 'branch_required', 'Esperaba branch_required: ' || sqlerrm;
  end;

  v := public.fn_register_self_as_employee('ADM-1', t12.v('s2'));
  select user_id, branch_id, status, email into e from public.employees where id = v;
  assert e.user_id = 'a1200000-0000-0000-0000-000000000001' and e.branch_id = t12.v('s2')
     and e.status = 'active' and e.email = 'admin@a12.mx', 'Registro mal creado';
  assert public.app_is_admin(t12.v('a')), 'El admin perdió su rol';
  assert public.app_my_employee_id() = v, 'No quedó vinculado';

  -- No se puede registrar dos veces
  begin
    perform public.fn_register_self_as_employee('ADM-2', t12.v('s1'));
    assert false, 'Debió rechazar el segundo registro';
  exception when others then
    assert sqlerrm = 'already_employee', 'Esperaba already_employee: ' || sqlerrm;
  end;
  raise notice 'OK 47a admin se registra como colaborador y conserva su rol';
end $$;
reset role;

-- Supervisor: solo en su alcance y sin elegir si solo tiene una sucursal
select t12.login('a1200000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare v uuid;
begin
  begin
    perform public.fn_register_self_as_employee('SUP-1', t12.v('s2'));
    assert false, 'Un supervisor no puede registrarse fuera de su alcance';
  exception when others then
    assert sqlerrm = 'invalid_branch', 'Esperaba invalid_branch: ' || sqlerrm;
  end;
  begin
    perform public.fn_register_self_as_employee('ADM-1', t12.v('s1'));
    assert false, 'Código repetido';
  exception when others then
    assert sqlerrm = 'code_taken', 'Esperaba code_taken: ' || sqlerrm;
  end;
  v := public.fn_register_self_as_employee('SUP-1');
  assert (select branch_id from public.employees where id = v) = t12.v('s1'), 'Sucursal inferida mal';
  assert (select role from public.user_roles where user_id = 'a1200000-0000-0000-0000-000000000002') = 'supervisor', 'Cambió el rol';
  raise notice 'OK 47b supervisor limitado a su sucursal';
end $$;
reset role;

-- Colaborador sin rol de gestión y usuario sin empresa: prohibido
select t12.login('a1200000-0000-0000-0000-000000000003');
set role authenticated;
do $$
begin
  begin
    perform public.fn_register_self_as_employee('COL-1', t12.v('s1'));
    assert false, 'Un colaborador no debe poder';
  exception when others then
    assert sqlerrm = 'forbidden', 'Esperaba forbidden: ' || sqlerrm;
  end;
end $$;
reset role;
select t12.login('b1200000-0000-0000-0000-000000000001');
set role authenticated;
do $$
begin
  begin
    perform public.fn_register_self_as_employee('X-1', t12.v('s1'));
    assert false, 'Sin empresa no debe poder';
  exception when others then
    assert sqlerrm = 'forbidden', 'Esperaba forbidden: ' || sqlerrm;
  end;
  raise notice 'OK 47c colaborador y usuario sin empresa rechazados';
end $$;
reset role;
select set_config('request.jwt.claim.sub', '', false);
