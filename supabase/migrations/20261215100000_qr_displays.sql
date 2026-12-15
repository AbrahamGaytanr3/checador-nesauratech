-- =====================================================================
-- Etapa 11 (extra): pantallas QR vinculadas (opción B confirmada por el dueño el 15-dic-2026).
--
-- Una tableta de recepción ya no necesita una sesión de supervisor. El administrador (o el
-- supervisor de la sucursal) genera un CÓDIGO DE VINCULACIÓN de un solo uso (10 caracteres, 15 min);
-- la tableta lo canjea una vez y recibe una credencial propia que SOLO sirve para pedir el QR de
-- esa sucursal. No lee ninguna otra información.
--
--   · Del código y de la credencial solo se guarda el hash SHA-256 (como qr_tokens).
--   · fn_pair_qr_display y fn_display_issue_qr son las ÚNICAS funciones ejecutables por `anon`
--     (la tableta no tiene sesión); no usan auth.uid() y no devuelven nada más que lo mínimo.
--   · Revocar una pantalla invalida su credencial y los QR vigentes que ella emitió.
--   · Todo se audita en audit_logs SIN hashes ni secretos.
-- =====================================================================

create table public.qr_displays (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null,
  branch_id          uuid not null,
  name               text not null check (char_length(btrim(name)) between 2 and 60),
  pairing_code_hash  bytea unique,
  pairing_expires_at timestamptz,
  device_token_hash  bytea unique,
  created_by         uuid references auth.users(id),
  created_at         timestamptz not null default now(),
  paired_at          timestamptz,
  last_seen_at       timestamptz,
  revoked_at         timestamptz,
  foreign key (branch_id, company_id) references public.branches(id, company_id) on delete cascade,
  -- O espera vincularse (código vigente) o ya está vinculada (credencial), nunca ambas cosas.
  check ((paired_at is null) = (device_token_hash is null)),
  check (device_token_hash is null or pairing_code_hash is null)
);
create index on public.qr_displays (branch_id, created_at desc);

alter table public.qr_displays enable row level security;
create policy qr_displays_select on public.qr_displays for select to authenticated
  using (public.app_can_supervise_branch(company_id, branch_id));
revoke all on public.qr_displays from anon, authenticated;
grant select on public.qr_displays to authenticated;

-- Qué pantalla emitió cada QR (para revocarlos todos si la tableta se pierde).
alter table public.qr_tokens add column display_id uuid references public.qr_displays(id) on delete set null;
create index on public.qr_tokens (display_id) where display_id is not null;

-- ---------------------------------------------------------------------
-- Código de vinculación: 10 caracteres sin 0/O/1/I (32 símbolos → 50 bits, sin sesgo módulo).
-- Interno: nadie lo ejecuta desde el cliente.
-- ---------------------------------------------------------------------
create or replace function public.app_new_pairing_code()
returns text
language plpgsql volatile set search_path = public, extensions as $$
declare
  v_alpha constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes bytea := extensions.gen_random_bytes(10);
  v_out   text := '';
  i       integer;
begin
  for i in 0..9 loop
    v_out := v_out || substr(v_alpha, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  return v_out;
end $$;

-- ---------------------------------------------------------------------
-- 1. Crear una pantalla pendiente de vincular. Devuelve el código en claro UNA sola vez.
-- ---------------------------------------------------------------------
create or replace function public.fn_create_qr_display(p_branch_id uuid, p_name text)
returns table (display_id uuid, pairing_code text, code_expires_at timestamptz)
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_company uuid;
  v_name    text := btrim(coalesce(p_name, ''));
  v_code    text;
  v_id      uuid;
  v_exp     timestamptz := now() + interval '15 minutes';
begin
  select b.company_id into v_company
  from public.branches b join public.companies c on c.id = b.company_id
  where b.id = p_branch_id and b.status = 'active' and c.status = 'active';

  if v_company is null or not public.app_can_supervise_branch(v_company, p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(v_name) not between 2 and 60 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  -- Limpieza: códigos que nadie canjeó (vencidos o ya revocados).
  delete from public.qr_displays d
   where d.branch_id = p_branch_id and d.device_token_hash is null
     and (d.revoked_at is not null or d.pairing_expires_at <= now());

  if (select count(*) from public.qr_displays d
       where d.branch_id = p_branch_id and d.revoked_at is null) >= 10 then
    raise exception 'too_many_displays' using errcode = '22023';
  end if;

  v_code := public.app_new_pairing_code();
  insert into public.qr_displays (company_id, branch_id, name, pairing_code_hash, pairing_expires_at, created_by)
  values (v_company, p_branch_id, v_name, extensions.digest(v_code, 'sha256'), v_exp, auth.uid())
  returning qr_displays.id into v_id;

  insert into public.audit_logs (company_id, actor_user_id, entity, entity_id, action, after_data)
  values (v_company, auth.uid(), 'qr_displays', v_id::text, 'create',
          jsonb_build_object('branch_id', p_branch_id, 'name', v_name));

  return query select v_id, v_code, v_exp;
end $$;

-- ---------------------------------------------------------------------
-- 2. Canjear el código (lo ejecuta la tableta, sin sesión). Un solo uso.
--    Cualquier fallo (inexistente, vencido, usado, revocado) responde igual: invalid_code.
-- ---------------------------------------------------------------------
create or replace function public.fn_pair_qr_display(p_code text)
returns table (device_token text, branch_name text, display_name text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_code   text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  v_d      public.qr_displays%rowtype;
  v_token  text;
  v_bname  text;
begin
  if char_length(v_code) <> 10 then
    raise exception 'invalid_code' using errcode = '22023';
  end if;

  select d.* into v_d
  from public.qr_displays d
  join public.branches b on b.id = d.branch_id and b.company_id = d.company_id and b.status = 'active'
  join public.companies c on c.id = d.company_id and c.status = 'active'
  where d.pairing_code_hash = extensions.digest(v_code, 'sha256')
    and d.pairing_expires_at > now()
    and d.revoked_at is null
    and d.paired_at is null
  for update of d;

  if v_d.id is null then
    raise exception 'invalid_code' using errcode = '22023';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  update public.qr_displays d
     set device_token_hash = extensions.digest(v_token, 'sha256'),
         pairing_code_hash = null, pairing_expires_at = null,
         paired_at = now(), last_seen_at = now()
   where d.id = v_d.id;

  select b.name into v_bname from public.branches b where b.id = v_d.branch_id;

  insert into public.audit_logs (company_id, actor_user_id, entity, entity_id, action, after_data)
  values (v_d.company_id, null, 'qr_displays', v_d.id::text, 'pair',
          jsonb_build_object('branch_id', v_d.branch_id, 'name', v_d.name));

  return query select v_token, v_bname, v_d.name;
end $$;

-- ---------------------------------------------------------------------
-- 3. Emitir un QR con la credencial de la pantalla (sin sesión).
--    invalid_device → credencial desconocida o revocada (la tableta debe volver a vincularse).
--    forbidden      → la sucursal o la empresa están desactivadas.
-- ---------------------------------------------------------------------
create or replace function public.fn_display_issue_qr(p_device_token text)
returns table (qr_id uuid, token text, expires_at timestamptz, branch_name text, display_name text, tz text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_d     public.qr_displays%rowtype;
  v_ttl   integer;
  v_bname text;
  v_tz    text;
  v_token text;
begin
  if p_device_token is null or p_device_token !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_device' using errcode = '42501';
  end if;

  select d.* into v_d
  from public.qr_displays d
  where d.device_token_hash = extensions.digest(p_device_token, 'sha256') and d.revoked_at is null;
  if v_d.id is null then
    raise exception 'invalid_device' using errcode = '42501';
  end if;

  select c.qr_ttl_seconds, b.name, coalesce(b.timezone, c.timezone_default)
    into v_ttl, v_bname, v_tz
  from public.branches b join public.companies c on c.id = b.company_id
  where b.id = v_d.branch_id and b.company_id = v_d.company_id
    and b.status = 'active' and c.status = 'active';
  if v_ttl is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.qr_displays d set last_seen_at = now() where d.id = v_d.id;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  return query
  insert into public.qr_tokens (company_id, branch_id, token_hash, issued_by, expires_at, display_id)
  values (v_d.company_id, v_d.branch_id, extensions.digest(v_token, 'sha256'), null,
          now() + make_interval(secs => v_ttl), v_d.id)
  returning qr_tokens.id, v_token, qr_tokens.expires_at, v_bname, v_d.name, v_tz;
end $$;

-- ---------------------------------------------------------------------
-- 4. Revocar una pantalla (o cancelar un código sin canjear) y los QR vigentes que emitió.
-- ---------------------------------------------------------------------
create or replace function public.fn_revoke_qr_display(p_display_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_d public.qr_displays%rowtype;
begin
  select d.* into v_d from public.qr_displays d where d.id = p_display_id;
  if v_d.id is null or not public.app_can_supervise_branch(v_d.company_id, v_d.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_d.revoked_at is not null then return; end if;

  update public.qr_displays d
     set revoked_at = now(), pairing_code_hash = null, pairing_expires_at = null
   where d.id = v_d.id;
  update public.qr_tokens t set revoked_at = now()
   where t.display_id = v_d.id and t.revoked_at is null and t.expires_at > now();

  insert into public.audit_logs (company_id, actor_user_id, entity, entity_id, action, after_data)
  values (v_d.company_id, auth.uid(), 'qr_displays', v_d.id::text, 'revoke',
          jsonb_build_object('branch_id', v_d.branch_id, 'name', v_d.name, 'was_paired', v_d.paired_at is not null));
end $$;

-- Permisos: por defecto nadie; solo las funciones públicas de la tableta llegan a anon.
revoke all on function
  public.app_new_pairing_code(),
  public.fn_create_qr_display(uuid, text),
  public.fn_pair_qr_display(text),
  public.fn_display_issue_qr(text),
  public.fn_revoke_qr_display(uuid)
  from public, anon, authenticated;
grant execute on function public.fn_create_qr_display(uuid, text), public.fn_revoke_qr_display(uuid)
  to authenticated;
grant execute on function public.fn_pair_qr_display(text), public.fn_display_issue_qr(text)
  to anon, authenticated;
