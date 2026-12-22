-- =====================================================================
-- Caso 52: datos legales de la empresa (razón social, RFC, registro patronal).
-- Cubre: el administrador los edita; el supervisor no; el CHECK de longitud del registro patronal.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t18;
create function t18.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
grant usage on schema t18 to authenticated, anon;
grant execute on all functions in schema t18 to authenticated, anon;

insert into auth.users (id, email) values
 ('a1800000-0000-0000-0000-000000000001','admin@a18.mx'),
 ('a1800000-0000-0000-0000-000000000002','sup@a18.mx');
insert into public.companies (id, name) values ('c1800000-0000-0000-0000-000000000001','Empresa 18');
update public.profiles set company_id = 'c1800000-0000-0000-0000-000000000001'
 where id in ('a1800000-0000-0000-0000-000000000001','a1800000-0000-0000-0000-000000000002');
insert into public.user_roles (user_id, company_id, role) values
 ('a1800000-0000-0000-0000-000000000001','c1800000-0000-0000-0000-000000000001','admin'),
 ('a1800000-0000-0000-0000-000000000002','c1800000-0000-0000-0000-000000000001','supervisor');

set role authenticated;

do $$
declare n int; ok boolean;
begin
  -- El administrador guarda registro patronal, RFC y razón social.
  perform t18.login('a1800000-0000-0000-0000-000000000001');
  update public.companies set employer_registration = 'Y1234567890', tax_id = 'XAXX010101000', legal_name = 'Empresa 18 SA de CV'
   where id = 'c1800000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALLA 52.1: el administrador no pudo guardar los datos legales (%)', n; end if;

  -- Longitud inválida (< 5) la rechaza el CHECK.
  begin
    update public.companies set employer_registration = 'abc' where id = 'c1800000-0000-0000-0000-000000000001';
    raise exception 'FALLA 52.2: aceptó un registro patronal de 3 caracteres';
  exception when check_violation then null; end;

  -- El supervisor no modifica nada (RLS: 0 filas).
  perform t18.login('a1800000-0000-0000-0000-000000000002');
  update public.companies set employer_registration = 'Z9999999999' where id = 'c1800000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLA 52.3: el supervisor modificó la empresa (%)', n; end if;
end $$;

reset role;
select 'OK caso 52: datos legales de la empresa' as resultado;
