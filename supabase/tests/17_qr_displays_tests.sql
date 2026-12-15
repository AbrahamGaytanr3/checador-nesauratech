-- =====================================================================
-- Caso 52: pantallas QR vinculadas (fn_create_qr_display, fn_pair_qr_display,
-- fn_display_issue_qr, fn_revoke_qr_display).
-- Cubre: permisos y alcance, formato y un solo uso del código, vencimiento, respuestas
-- iguales ante cualquier fallo, credencial inválida/revocada, QR emitido válido para registrar,
-- revocación en cascada, sucursal desactivada, RLS, auditoría sin secretos y permisos de ejecución.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema t17;
create function t17.login(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false); $$;
create function t17.v(k text) returns uuid language sql as $$
  select current_setting('t17.' || k)::uuid; $$;
create function t17.s(k text) returns text language sql as $$
  select current_setting('t17.' || k); $$;
grant usage on schema t17 to authenticated, anon;
grant execute on all functions in schema t17 to authenticated, anon;

insert into auth.users (id, email) values
 ('a1700000-0000-0000-0000-000000000001','admin@a17.mx'),
 ('a1700000-0000-0000-0000-000000000002','sup1@a17.mx'),
 ('a1700000-0000-0000-0000-000000000003','sup2@a17.mx'),
 ('a1700000-0000-0000-0000-000000000004','colab@a17.mx'),
 ('b1700000-0000-0000-0000-000000000001','admin@b17.mx');

select t17.login('a1700000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t17.a', public.fn_create_company('Empresa A17', 'S1', 'America/Mexico_City')::text, false);
reset role;
select t17.login('b1700000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t17.b', public.fn_create_company('Empresa B17', 'B1', 'America/Mexico_City')::text, false);
reset role;

select set_config('t17.s1', (select id::text from public.branches where company_id = t17.v('a')), false);
insert into public.branches (company_id, name, timezone) values (t17.v('a'), 'S2', 'America/Tijuana');
select set_config('t17.s2', (select id::text from public.branches where company_id = t17.v('a') and name = 'S2'), false);
update public.companies set registration_method = 'qr' where id = t17.v('a');
update public.profiles set company_id = t17.v('a') where id in
  ('a1700000-0000-0000-0000-000000000002','a1700000-0000-0000-0000-000000000003','a1700000-0000-0000-0000-000000000004');
insert into public.user_roles (user_id, company_id, role, branch_id) values
 ('a1700000-0000-0000-0000-000000000002', t17.v('a'), 'supervisor', t17.v('s1')),
 ('a1700000-0000-0000-0000-000000000003', t17.v('a'), 'supervisor', t17.v('s2')),
 ('a1700000-0000-0000-0000-000000000004', t17.v('a'), 'collaborator', null);
insert into public.employees (company_id, branch_id, user_id, employee_code, full_name) values
 (t17.v('a'), t17.v('s1'), 'a1700000-0000-0000-0000-000000000004', 'Q-01', 'Colab Q');

-- 52a. Crear: admin y supervisor de la sucursal; formato del código; solo se guarda el hash.
select t17.login('a1700000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare r record;
begin
  select * into r from public.fn_create_qr_display(t17.v('s1'), '  Recepción  ');
  assert r.pairing_code ~ '^[2-9A-HJ-NP-Z]{10}$', 'formato del código: ' || r.pairing_code;
  assert r.code_expires_at > now() + interval '14 minutes' and r.code_expires_at <= now() + interval '15 minutes',
    'vigencia 15 min';
  perform set_config('t17.d1', r.display_id::text, false);
  perform set_config('t17.code1', r.pairing_code, false);
  assert (select name from public.qr_displays where id = r.display_id) = 'Recepción', 'nombre sin espacios';
  assert not exists (select 1 from public.qr_displays where encode(pairing_code_hash, 'hex') = r.pairing_code),
    'el código no se guarda en claro';
  assert (select paired_at is null and device_token_hash is null from public.qr_displays where id = r.display_id),
    'queda pendiente de vincular';
  raise notice 'OK 52a crear pantalla (admin)';
end $$;
reset role;

select t17.login('a1700000-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare r record;
begin
  select * into r from public.fn_create_qr_display(t17.v('s1'), 'Tableta supervisor');
  perform set_config('t17.d_sup', r.display_id::text, false);
  raise notice 'OK 52a2 crear pantalla (supervisor de la sucursal)';
end $$;
reset role;

-- 52b. Permisos y validaciones al crear.
select t17.login('a1700000-0000-0000-0000-000000000003');   -- supervisor de OTRA sucursal
set role authenticated;
do $$
begin
  begin perform public.fn_create_qr_display(t17.v('s1'), 'Intruso'); assert false, 'otra sucursal';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 52b1 supervisor de otra sucursal no crea';
end $$;
reset role;
select t17.login('a1700000-0000-0000-0000-000000000004');   -- colaborador
set role authenticated;
do $$
begin
  begin perform public.fn_create_qr_display(t17.v('s1'), 'Colab'); assert false, 'colaborador';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 52b2 colaborador no crea';
end $$;
reset role;
select t17.login('b1700000-0000-0000-0000-000000000001');   -- admin de otra empresa
set role authenticated;
do $$
begin
  begin perform public.fn_create_qr_display(t17.v('s1'), 'Otra empresa'); assert false, 'otra empresa';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 52b3 admin de otra empresa no crea';
end $$;
reset role;
select t17.login('a1700000-0000-0000-0000-000000000001');
set role authenticated;
do $$
begin
  begin perform public.fn_create_qr_display(t17.v('s1'), ' x '); assert false, 'nombre corto';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_name'; end;
  begin perform public.fn_create_qr_display(t17.v('s1'), repeat('n', 61)); assert false, 'nombre largo';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_name'; end;
  begin perform public.fn_create_qr_display(t17.v('s1'), null); assert false, 'nombre nulo';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_name'; end;
  begin perform public.fn_create_qr_display(gen_random_uuid(), 'Sucursal inexistente'); assert false, 'sucursal inexistente';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 52b4 validaciones de nombre y sucursal';
end $$;
reset role;

-- 52c. Canjear el código como anon: acepta minúsculas y guion; un solo uso; el token no se guarda en claro.
set role anon;
do $$
declare r record; v_code text := t17.s('code1');
begin
  select * into r from public.fn_pair_qr_display(lower(substr(v_code, 1, 5) || '-' || substr(v_code, 6)));
  assert r.device_token ~ '^[0-9a-f]{64}$', 'token de 64 hex';
  assert r.branch_name = 'S1' and r.display_name = 'Recepción', 'datos mínimos: ' || r.branch_name;
  perform set_config('t17.tok1', r.device_token, false);
  begin perform public.fn_pair_qr_display(v_code); assert false, 'segundo uso del código';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_code'; end;
  raise notice 'OK 52c canje de un solo uso';
end $$;
reset role;
do $$
begin
  assert not exists (select 1 from public.qr_displays where encode(device_token_hash, 'hex') = t17.s('tok1')),
    'el token no se guarda en claro';
  assert (select paired_at is not null and pairing_code_hash is null and pairing_expires_at is null
            and device_token_hash is not null and last_seen_at is not null
          from public.qr_displays where id = t17.v('d1')), 'queda vinculada y sin código';
  raise notice 'OK 52c2 estado tras vincular';
end $$;

-- 52d. Todos los fallos responden igual (invalid_code): vacío, corto, desconocido, vencido, revocado, nulo.
select t17.login('a1700000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t17.code_exp',  (select pairing_code from public.fn_create_qr_display(t17.v('s1'), 'Vencida')), false);
select set_config('t17.code_rev',  (select pairing_code from public.fn_create_qr_display(t17.v('s1'), 'Revocada')), false);
select set_config('t17.code_off',  (select pairing_code from public.fn_create_qr_display(t17.v('s2'), 'Sucursal apagada')), false);
reset role;
update public.qr_displays set pairing_expires_at = now() - interval '1 second' where name = 'Vencida';
select set_config('t17.d_rev', (select id::text from public.qr_displays where name = 'Revocada'), false);
select t17.login('a1700000-0000-0000-0000-000000000001');
set role authenticated;
select public.fn_revoke_qr_display(t17.v('d_rev'));
reset role;
update public.branches set status = 'inactive' where id = t17.v('s2');
set role anon;
do $$
declare v_x text;
begin
  foreach v_x in array array[
    '', 'ABC', 'ZZZZZZZZZZ', t17.s('code_exp'), t17.s('code_rev'), t17.s('code_off'), '2222222222222'
  ] loop
    begin perform public.fn_pair_qr_display(v_x); assert false, 'debía fallar: ' || v_x;
    exception when sqlstate '22023' then assert sqlerrm = 'invalid_code', 'mensaje uniforme: ' || sqlerrm; end;
  end loop;
  begin perform public.fn_pair_qr_display(null); assert false, 'nulo';
  exception when sqlstate '22023' then assert sqlerrm = 'invalid_code'; end;
  raise notice 'OK 52d fallos de canje uniformes (vencido, revocado, sucursal inactiva, inexistente)';
end $$;
reset role;
update public.branches set status = 'active' where id = t17.v('s2');

-- 52e. Emitir QR con la credencial (anon): vigencia de la empresa, sin hash en claro, ligado a la pantalla.
set role anon;
do $$
declare r record;
begin
  select * into r from public.fn_display_issue_qr(t17.s('tok1'));
  assert r.token ~ '^[0-9a-f]{64}$', 'token QR de 64 hex';
  assert r.branch_name = 'S1' and r.display_name = 'Recepción' and r.tz = 'America/Mexico_City', 'datos de la pantalla';
  assert r.expires_at > now() + interval '55 seconds' and r.expires_at <= now() + interval '61 seconds', 'vigencia de 60 s';
  perform set_config('t17.qr1', r.token, false);
  perform set_config('t17.qr1_id', r.qr_id::text, false);
  raise notice 'OK 52e emisión con credencial';
end $$;
reset role;
do $$
begin
  assert (select display_id from public.qr_tokens where id = t17.v('qr1_id')) = t17.v('d1'), 'QR ligado a la pantalla';
  assert (select issued_by is null from public.qr_tokens where id = t17.v('qr1_id')), 'sin usuario emisor';
  assert not exists (select 1 from public.qr_tokens where encode(token_hash, 'hex') = t17.s('qr1')), 'sin token en claro';
  assert (select last_seen_at >= now() - interval '1 minute' from public.qr_displays where id = t17.v('d1')), 'last_seen_at';
  raise notice 'OK 52e2 QR ligado a la pantalla y sin secretos';
end $$;

-- 52f. Credencial inválida: desconocida, mal formada, nula, con mayúsculas.
set role anon;
do $$
declare v_x text;
begin
  foreach v_x in array array[repeat('a', 64), 'zz', '', upper(t17.s('tok1')), t17.s('tok1') || '0'] loop
    begin perform public.fn_display_issue_qr(v_x); assert false, 'debía fallar: ' || v_x;
    exception when insufficient_privilege then assert sqlerrm = 'invalid_device', 'mensaje: ' || sqlerrm; end;
  end loop;
  begin perform public.fn_display_issue_qr(null); assert false, 'nulo';
  exception when insufficient_privilege then assert sqlerrm = 'invalid_device'; end;
  raise notice 'OK 52f credenciales inválidas';
end $$;
reset role;

-- 52g. El QR emitido por la pantalla sirve para registrar asistencia (y solo en su sucursal).
select t17.login('a1700000-0000-0000-0000-000000000004');
set role authenticated;
do $$
declare r jsonb;
begin
  r := public.fn_register_attendance('check_in', gen_random_uuid(), p_qr_token => t17.s('qr1'));
  assert (r->>'ok')::boolean and r->>'method' = 'qr', 'QR de la pantalla válido: ' || r::text;
  raise notice 'OK 52g el QR de la pantalla registra asistencia';
end $$;
reset role;

-- 52h. Revocar: invalida la credencial y los QR vigentes que emitió; no toca los de otras pantallas.
set role anon;
select set_config('t17.qr_keep',
  (select token from public.fn_display_issue_qr(t17.s('tok1'))), false);
reset role;
select t17.login('a1700000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('t17.code2', (select pairing_code from public.fn_create_qr_display(t17.v('s1'), 'Segunda')), false);
reset role;
set role anon;
select set_config('t17.tok2', (select device_token from public.fn_pair_qr_display(t17.s('code2'))), false);
select set_config('t17.qr2', (select token from public.fn_display_issue_qr(t17.s('tok2'))), false);
reset role;
select t17.login('a1700000-0000-0000-0000-000000000003');   -- supervisor de otra sucursal
set role authenticated;
do $$
begin
  begin perform public.fn_revoke_qr_display(t17.v('d1')); assert false, 'otra sucursal revoca';
  exception when insufficient_privilege then null; end;
  begin perform public.fn_revoke_qr_display(gen_random_uuid()); assert false, 'inexistente';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select t17.login('a1700000-0000-0000-0000-000000000002');   -- supervisor de la sucursal
set role authenticated;
select public.fn_revoke_qr_display(t17.v('d1'));
select public.fn_revoke_qr_display(t17.v('d1'));              -- repetir no falla
reset role;
do $$
begin
  assert (select revoked_at is not null from public.qr_displays where id = t17.v('d1')), 'pantalla revocada';
  assert not exists (select 1 from public.qr_tokens where display_id = t17.v('d1') and expires_at > now() and revoked_at is null),
    'sus QR vigentes quedan revocados';
  assert exists (select 1 from public.qr_tokens t join public.qr_displays d on d.id = t.display_id
                  where d.name = 'Segunda' and t.revoked_at is null), 'los QR de otra pantalla siguen vigentes';
  raise notice 'OK 52h revocación en cascada';
end $$;
set role anon;
do $$
begin
  begin perform public.fn_display_issue_qr(t17.s('tok1')); assert false, 'credencial revocada';
  exception when insufficient_privilege then assert sqlerrm = 'invalid_device'; end;
  perform public.fn_display_issue_qr(t17.s('tok2'));           -- la otra sigue funcionando
  raise notice 'OK 52h2 credencial revocada deja de servir';
end $$;
reset role;
select t17.login('a1700000-0000-0000-0000-000000000004');
set role authenticated;
do $$
declare r jsonb;
begin
  r := public.fn_register_attendance('check_out', gen_random_uuid(), p_qr_token => t17.s('qr_keep'));
  assert r->>'code' = 'qr_revoked', 'QR revocado no registra: ' || r::text;
  raise notice 'OK 52h3 QR revocado rechazado al registrar';
end $$;
reset role;

-- 52i. Sucursal o empresa desactivadas: forbidden.
update public.branches set status = 'inactive' where id = t17.v('s1');
set role anon;
do $$
begin
  begin perform public.fn_display_issue_qr(t17.s('tok2')); assert false, 'sucursal inactiva';
  exception when insufficient_privilege then assert sqlerrm = 'forbidden', 'mensaje: ' || sqlerrm; end;
end $$;
reset role;
update public.branches set status = 'active' where id = t17.v('s1');
update public.companies set status = 'inactive' where id = t17.v('a');
set role anon;
do $$
begin
  begin perform public.fn_display_issue_qr(t17.s('tok2')); assert false, 'empresa inactiva';
  exception when insufficient_privilege then assert sqlerrm = 'forbidden'; end;
  raise notice 'OK 52i sucursal o empresa desactivadas';
end $$;
reset role;
update public.companies set status = 'active' where id = t17.v('a');

-- 52j. Límite de 10 pantallas activas por sucursal y limpieza de códigos sin canjear.
select t17.login('a1700000-0000-0000-0000-000000000001');
set role authenticated;
do $$
declare i integer; n integer;
begin
  select count(*) into n from public.qr_displays where branch_id = t17.v('s1') and revoked_at is null;
  for i in 1..(10 - n) loop
    perform public.fn_create_qr_display(t17.v('s1'), 'Relleno ' || i);
  end loop;
  begin perform public.fn_create_qr_display(t17.v('s1'), 'Una de más'); assert false, 'límite de 10';
  exception when sqlstate '22023' then assert sqlerrm = 'too_many_displays'; end;
  raise notice 'OK 52j límite de pantallas activas';
end $$;
reset role;
update public.qr_displays set pairing_expires_at = now() - interval '1 minute'
 where branch_id = t17.v('s1') and name like 'Relleno%';
select t17.login('a1700000-0000-0000-0000-000000000001');
set role authenticated;
do $$
begin
  perform public.fn_create_qr_display(t17.v('s1'), 'Tras limpieza');
  assert not exists (select 1 from public.qr_displays where name like 'Relleno%'), 'se limpian los códigos vencidos sin canjear';
  assert exists (select 1 from public.qr_displays where name = 'Recepción'), 'las vinculadas se conservan';
  raise notice 'OK 52j2 limpieza de códigos vencidos';
end $$;
reset role;

-- 52k. RLS: quien supervisa la sucursal ve sus pantallas; nadie más; nadie escribe directo.
select t17.login('a1700000-0000-0000-0000-000000000002');
set role authenticated;
do $$
begin
  assert (select count(*) from public.qr_displays) > 0, 'supervisor ve las de su sucursal';
  assert not exists (select 1 from public.qr_displays where branch_id <> t17.v('s1')), 'solo su sucursal';
  begin update public.qr_displays set name = 'Hack'; assert false, 'update directo';
  exception when insufficient_privilege then null; end;
  begin insert into public.qr_displays (company_id, branch_id, name) values (t17.v('a'), t17.v('s1'), 'Hack'); assert false, 'insert directo';
  exception when insufficient_privilege then null; end;
  begin delete from public.qr_displays; assert false, 'delete directo';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 52k RLS supervisor y escritura directa bloqueada';
end $$;
reset role;
select t17.login('a1700000-0000-0000-0000-000000000003');
set role authenticated;
do $$ begin
  assert (select count(*) from public.qr_displays where branch_id = t17.v('s1')) = 0, 'otra sucursal no ve';
end $$;
reset role;
select t17.login('a1700000-0000-0000-0000-000000000004');
set role authenticated;
do $$ begin assert (select count(*) from public.qr_displays) = 0, 'colaborador no ve'; end $$;
reset role;
select t17.login('b1700000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin assert (select count(*) from public.qr_displays) = 0, 'otra empresa no ve'; raise notice 'OK 52k2 RLS de lectura'; end $$;
reset role;
set role anon;
do $$
begin
  begin perform 1 from public.qr_displays; assert false, 'anon lee la tabla';
  exception when insufficient_privilege then null; end;
  raise notice 'OK 52k3 anon sin acceso a la tabla';
end $$;
reset role;

-- 52l. Auditoría: create / pair / revoke, sin hashes ni tokens.
do $$
begin
  assert exists (select 1 from public.audit_logs where entity = 'qr_displays' and action = 'create' and entity_id = t17.s('d1')), 'auditoría create';
  assert exists (select 1 from public.audit_logs where entity = 'qr_displays' and action = 'pair' and entity_id = t17.s('d1')
                   and actor_user_id is null), 'auditoría pair (sin usuario)';
  assert exists (select 1 from public.audit_logs where entity = 'qr_displays' and action = 'revoke' and entity_id = t17.s('d1')
                   and actor_user_id = 'a1700000-0000-0000-0000-000000000002'), 'auditoría revoke con el supervisor';
  assert not exists (
    select 1 from public.audit_logs
     where entity = 'qr_displays'
       and (after_data::text ~* 'hash|token|code' or coalesce(before_data::text, '') ~* 'hash|token|code')),
    'la auditoría no guarda secretos';
  raise notice 'OK 52l auditoría sin secretos';
end $$;

-- 52m. Permisos de ejecución.
do $$
begin
  assert has_function_privilege('anon', 'public.fn_pair_qr_display(text)', 'execute'), 'anon canjea';
  assert has_function_privilege('anon', 'public.fn_display_issue_qr(text)', 'execute'), 'anon emite con credencial';
  assert not has_function_privilege('anon', 'public.fn_create_qr_display(uuid,text)', 'execute'), 'anon no crea';
  assert not has_function_privilege('anon', 'public.fn_revoke_qr_display(uuid)', 'execute'), 'anon no revoca';
  assert has_function_privilege('authenticated', 'public.fn_create_qr_display(uuid,text)', 'execute'), 'authenticated crea';
  assert has_function_privilege('authenticated', 'public.fn_revoke_qr_display(uuid)', 'execute'), 'authenticated revoca';
  assert not has_function_privilege('anon', 'public.app_new_pairing_code()', 'execute'), 'anon sin auxiliar';
  assert not has_function_privilege('authenticated', 'public.app_new_pairing_code()', 'execute'), 'authenticated sin auxiliar';
  raise notice 'OK 52m permisos de ejecución';
end $$;
