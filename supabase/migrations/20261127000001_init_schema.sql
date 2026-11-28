-- =====================================================================
-- NesAura Tech | Checador de Entrada Digital
-- Migración 0001: esquema base multiempresa, RLS y funciones de asistencia
-- Base: Documento 05 (Modelo de datos) y Documento 02 (Reglas de negocio)
-- Destino: Supabase (PostgreSQL 15+)
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 1. Tipos
-- ---------------------------------------------------------------------
create type public.registration_method      as enum ('gps', 'qr', 'gps_qr');
create type public.app_role                 as enum ('admin', 'supervisor', 'collaborator');
create type public.record_status            as enum ('active', 'inactive');
create type public.attendance_event_type    as enum ('check_in', 'break_start', 'break_end', 'check_out');
create type public.attendance_method        as enum ('gps', 'qr', 'gps_qr', 'manual');
create type public.attendance_event_status  as enum ('accepted', 'voided');
create type public.incident_status          as enum ('open', 'resolved', 'dismissed');

-- ---------------------------------------------------------------------
-- 2. Utilidades
-- ---------------------------------------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Valida que una zona horaria exista (no se puede hacer en un CHECK).
create or replace function public.tg_validate_timezone()
returns trigger language plpgsql as $$
declare
  v_tz text;
begin
  v_tz := case tg_table_name
            when 'companies' then to_jsonb(new)->>'timezone_default'
            else to_jsonb(new)->>'timezone'
          end;
  if v_tz is not null then
    perform now() at time zone v_tz;  -- lanza error si la zona no existe
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 3. Tablas
-- ---------------------------------------------------------------------
create table public.companies (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null check (length(btrim(name)) between 2 and 120),
  legal_name           text,
  tax_id               text,
  status               public.record_status not null default 'active',
  timezone_default     text not null default 'America/Mexico_City',
  registration_method  public.registration_method not null default 'gps',
  gps_max_accuracy_m   integer not null default 100 check (gps_max_accuracy_m between 5 and 1000),
  gps_tolerance_m      integer not null default 20  check (gps_tolerance_m between 0 and 500),
  qr_ttl_seconds       integer not null default 60  check (qr_ttl_seconds between 15 and 3600),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table public.branches (
  id                   uuid primary key default gen_random_uuid(),
  company_id           uuid not null references public.companies(id) on delete restrict,
  name                 text not null check (length(btrim(name)) between 2 and 120),
  address              text,
  timezone             text,                               -- null = hereda de la empresa
  registration_method  public.registration_method,         -- null = hereda de la empresa (RN-09)
  status               public.record_status not null default 'active',
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (id, company_id),
  unique (company_id, name)
);

-- Perfil 1:1 con auth.users. En el MVP un usuario pertenece a una sola empresa.
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  company_id  uuid references public.companies(id) on delete restrict,
  full_name   text,
  status      public.record_status not null default 'active',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, company_id)
);

create table public.user_roles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null,
  company_id  uuid not null,
  role        public.app_role not null,
  branch_id   uuid,                                       -- alcance opcional por sucursal
  created_at  timestamptz not null default now(),
  foreign key (user_id, company_id)   references public.profiles(id, company_id) on delete cascade,
  foreign key (branch_id, company_id) references public.branches(id, company_id) on delete cascade,
  unique nulls not distinct (user_id, role, branch_id)
);

create table public.employees (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies(id) on delete restrict,
  branch_id       uuid not null,
  user_id         uuid unique,
  employee_code   text not null check (length(btrim(employee_code)) between 1 and 40),
  full_name       text not null check (length(btrim(full_name)) between 2 and 160),
  email           text,
  status          public.record_status not null default 'active',
  deactivated_at  timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- Garantiza employee.company_id = branch.company_id (Doc 05, regla de integridad)
  foreign key (branch_id, company_id) references public.branches(id, company_id),
  foreign key (user_id, company_id)   references public.profiles(id, company_id),
  unique (id, company_id),
  unique (company_id, employee_code)
);

create table public.schedules (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies(id) on delete restrict,
  branch_id          uuid,
  name               text not null,
  start_time         time not null,
  end_time           time not null,
  break_minutes      integer not null default 0 check (break_minutes between 0 and 240),
  tolerance_minutes  integer not null default 10 check (tolerance_minutes between 0 and 120),
  days_of_week       smallint[] not null default '{1,2,3,4,5}',   -- ISO: 1=lunes ... 7=domingo
  crosses_midnight   boolean generated always as (end_time <= start_time) stored,  -- RN-08
  active             boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  foreign key (branch_id, company_id) references public.branches(id, company_id),
  unique (id, company_id),
  check (days_of_week <@ '{1,2,3,4,5,6,7}'::smallint[] and cardinality(days_of_week) > 0)
);

create table public.employee_schedules (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null,
  employee_id     uuid not null,
  schedule_id     uuid not null,
  effective_from  date not null default current_date,
  effective_to    date,
  created_at      timestamptz not null default now(),
  foreign key (employee_id, company_id) references public.employees(id, company_id) on delete cascade,
  foreign key (schedule_id, company_id) references public.schedules(id, company_id),
  check (effective_to is null or effective_to >= effective_from)
);

create table public.geofences (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null,
  branch_id   uuid not null,
  name        text not null default 'Principal',
  center_lat  numeric(9,6) not null check (center_lat between -90 and 90),
  center_lng  numeric(9,6) not null check (center_lng between -180 and 180),
  radius_m    integer not null check (radius_m between 10 and 5000),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (branch_id, company_id) references public.branches(id, company_id) on delete cascade
);

-- Nunca se guarda el token en texto plano: solo su hash SHA-256.
create table public.qr_tokens (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null,
  branch_id   uuid not null,
  token_hash  bytea not null unique,
  issued_by   uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  revoked_at  timestamptz,
  foreign key (branch_id, company_id) references public.branches(id, company_id) on delete cascade,
  check (expires_at > created_at)
);

create table public.attendance_events (
  id                 uuid primary key default gen_random_uuid(),
  seq                bigint generated always as identity,          -- orden determinista
  company_id         uuid not null,
  branch_id          uuid not null,
  employee_id        uuid not null,
  event_type         public.attendance_event_type not null,
  server_timestamp   timestamptz not null default clock_timestamp(),          -- RN-05: hora oficial del servidor
  timezone           text not null,                               -- zona de la sucursal al registrar
  method             public.attendance_method not null,
  latitude           numeric(9,6),
  longitude          numeric(9,6),
  accuracy_m         numeric(8,2),
  distance_m         numeric(10,2),
  qr_token_id        uuid references public.qr_tokens(id),
  status             public.attendance_event_status not null default 'accepted',
  idempotency_key    uuid,
  created_by         uuid references auth.users(id),
  reason             text,                                        -- obligatorio en registros manuales
  voided_at          timestamptz,
  voided_by          uuid references auth.users(id),
  void_reason        text,
  created_at         timestamptz not null default now(),
  foreign key (employee_id, company_id) references public.employees(id, company_id),
  foreign key (branch_id, company_id)   references public.branches(id, company_id),
  unique (employee_id, idempotency_key),
  unique (id, company_id),
  check (method <> 'manual' or (reason is not null and length(btrim(reason)) >= 10)),
  check (status <> 'voided' or (voided_at is not null and void_reason is not null))
);

-- Intentos rechazados relevantes. Por privacidad NO se guardan coordenadas,
-- solo distancia calculada y precisión reportada.
create table public.attendance_attempts (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid,
  branch_id     uuid,
  employee_id   uuid,
  user_id       uuid,
  event_type    public.attendance_event_type,
  method        public.registration_method,
  reason_code   text not null,
  accuracy_m    numeric(8,2),
  distance_m    numeric(10,2),
  created_at    timestamptz not null default now()
);

create table public.incidents (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null,
  employee_id      uuid not null,
  event_id         uuid,
  incident_date    date not null default current_date,
  type             text not null check (type in ('late','missing_check_in','missing_check_out',
                                                 'incomplete_break','manual_correction','other')),
  status           public.incident_status not null default 'open',
  detail           text,
  resolution_note  text,
  resolved_by      uuid references auth.users(id),
  resolved_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (employee_id, company_id) references public.employees(id, company_id),
  foreign key (event_id, company_id)    references public.attendance_events(id, company_id)
);

create table public.audit_logs (
  id             bigint generated always as identity primary key,
  company_id     uuid,
  actor_user_id  uuid,
  entity         text not null,
  entity_id      text,
  action         text not null,
  before_data    jsonb,
  after_data     jsonb,
  created_at     timestamptz not null default now()
);

create table public.subscriptions (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id) on delete restrict,
  plan_code      text not null default 'trial',
  status         text not null default 'trialing' check (status in ('trialing','active','past_due','canceled')),
  max_employees  integer not null default 10 check (max_employees > 0),
  starts_at      timestamptz not null default now(),
  ends_at        timestamptz,
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. Índices (Doc 05, sección 5)
-- ---------------------------------------------------------------------
create index on public.attendance_events (company_id, employee_id, server_timestamp desc);
create index on public.attendance_events (company_id, branch_id, server_timestamp desc);
create index on public.employees (company_id, branch_id, status);
create index on public.qr_tokens (branch_id, expires_at);
create index on public.user_roles (user_id, company_id);
create index on public.incidents (company_id, status, incident_date);
create index on public.audit_logs (company_id, created_at desc);
create index on public.attendance_attempts (company_id, created_at desc);
create index on public.employee_schedules (employee_id, effective_from);

-- ---------------------------------------------------------------------
-- 5. Triggers de mantenimiento
-- ---------------------------------------------------------------------
create trigger trg_companies_updated  before update on public.companies  for each row execute function public.tg_set_updated_at();
create trigger trg_branches_updated   before update on public.branches   for each row execute function public.tg_set_updated_at();
create trigger trg_profiles_updated   before update on public.profiles   for each row execute function public.tg_set_updated_at();
create trigger trg_employees_updated  before update on public.employees  for each row execute function public.tg_set_updated_at();
create trigger trg_schedules_updated  before update on public.schedules  for each row execute function public.tg_set_updated_at();
create trigger trg_geofences_updated  before update on public.geofences  for each row execute function public.tg_set_updated_at();
create trigger trg_incidents_updated  before update on public.incidents  for each row execute function public.tg_set_updated_at();

create trigger trg_companies_tz before insert or update on public.companies for each row execute function public.tg_validate_timezone();
create trigger trg_branches_tz  before insert or update on public.branches  for each row execute function public.tg_validate_timezone();

-- Crea el perfil automáticamente al registrarse un usuario en Supabase Auth.
create or replace function public.tg_handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.tg_handle_new_user();

-- Baja lógica de un colaborador desactiva también su perfil (y viceversa al reactivar).
create or replace function public.tg_employee_status_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    new.deactivated_at := case when new.status = 'inactive' then now() else null end;
    if new.user_id is not null then
      update public.profiles set status = new.status where id = new.user_id;
    end if;
  end if;
  return new;
end $$;

create trigger trg_employee_status_sync
  before update of status on public.employees
  for each row execute function public.tg_employee_status_sync();

-- ---------------------------------------------------------------------
-- 6. Auditoría genérica (RNF Auditoría: quién, cuándo, qué)
-- ---------------------------------------------------------------------
create or replace function public.tg_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_company uuid;
begin
  v_company := case when tg_table_name = 'companies'
                    then (v_row->>'id')::uuid
                    else (v_row->>'company_id')::uuid end;
  insert into public.audit_logs (company_id, actor_user_id, entity, entity_id, action, before_data, after_data)
  values (v_company, auth.uid(), tg_table_name, v_row->>'id', lower(tg_op), v_old, v_new);
  return coalesce(new, old);
end $$;

create trigger trg_audit_companies          after insert or update or delete on public.companies          for each row execute function public.tg_audit();
create trigger trg_audit_branches           after insert or update or delete on public.branches           for each row execute function public.tg_audit();
create trigger trg_audit_user_roles         after insert or update or delete on public.user_roles         for each row execute function public.tg_audit();
create trigger trg_audit_employees          after insert or update or delete on public.employees          for each row execute function public.tg_audit();
create trigger trg_audit_schedules          after insert or update or delete on public.schedules          for each row execute function public.tg_audit();
create trigger trg_audit_employee_schedules after insert or update or delete on public.employee_schedules for each row execute function public.tg_audit();
create trigger trg_audit_geofences          after insert or update or delete on public.geofences          for each row execute function public.tg_audit();
create trigger trg_audit_incidents          after update or delete on public.incidents                    for each row execute function public.tg_audit();
create trigger trg_audit_qr_revoke          after update on public.qr_tokens                              for each row execute function public.tg_audit();
create trigger trg_audit_attendance_change  after update or delete on public.attendance_events            for each row execute function public.tg_audit();

-- ---------------------------------------------------------------------
-- 7. Funciones auxiliares de autorización (usadas por RLS)
-- ---------------------------------------------------------------------
create or replace function public.app_user_company_id()
returns uuid language sql stable security definer set search_path = public as $$
  select company_id from public.profiles where id = auth.uid() and status = 'active';
$$;

create or replace function public.app_has_role(p_company uuid, p_roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id and p.company_id = ur.company_id
    where ur.user_id = auth.uid()
      and ur.company_id = p_company
      and ur.role = any (p_roles)
      and p.status = 'active'
  );
$$;

create or replace function public.app_is_admin(p_company uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.app_has_role(p_company, array['admin']::public.app_role[]);
$$;

-- Administrador de la empresa, o supervisor sin alcance (toda la empresa) o con alcance a esa sucursal.
create or replace function public.app_can_supervise_branch(p_company uuid, p_branch uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.app_is_admin(p_company) or exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id and p.company_id = ur.company_id
    where ur.user_id = auth.uid()
      and ur.company_id = p_company
      and ur.role = 'supervisor'
      and (ur.branch_id is null or ur.branch_id = p_branch)
      and p.status = 'active'
  );
$$;

create or replace function public.app_my_employee_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.employees where user_id = auth.uid() and status = 'active';
$$;

-- Distancia en metros (Haversine).
create or replace function public.app_distance_m(lat1 numeric, lng1 numeric, lat2 numeric, lng2 numeric)
returns numeric language sql immutable as $$
  select (2 * 6371000 * asin(sqrt(
           power(sin(radians((lat2 - lat1)::float8) / 2), 2) +
           cos(radians(lat1::float8)) * cos(radians(lat2::float8)) *
           power(sin(radians((lng2 - lng1)::float8) / 2), 2)
         )))::numeric;
$$;

-- ---------------------------------------------------------------------
-- 8. Row Level Security
-- ---------------------------------------------------------------------
alter table public.companies           enable row level security;
alter table public.branches            enable row level security;
alter table public.profiles            enable row level security;
alter table public.user_roles          enable row level security;
alter table public.employees           enable row level security;
alter table public.schedules           enable row level security;
alter table public.employee_schedules  enable row level security;
alter table public.geofences           enable row level security;
alter table public.qr_tokens           enable row level security;
alter table public.attendance_events   enable row level security;
alter table public.attendance_attempts enable row level security;
alter table public.incidents           enable row level security;
alter table public.audit_logs          enable row level security;
alter table public.subscriptions       enable row level security;

-- companies
create policy companies_select on public.companies for select to authenticated
  using (id = public.app_user_company_id());
create policy companies_update on public.companies for update to authenticated
  using (public.app_is_admin(id)) with check (public.app_is_admin(id));

-- branches
create policy branches_select on public.branches for select to authenticated
  using (company_id = public.app_user_company_id());
create policy branches_write on public.branches for all to authenticated
  using (public.app_is_admin(company_id)) with check (public.app_is_admin(company_id));

-- profiles: propio perfil o administrador de la misma empresa
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or (company_id is not null and public.app_is_admin(company_id)));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- user_roles
create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.app_is_admin(company_id));
create policy user_roles_write on public.user_roles for all to authenticated
  using (public.app_is_admin(company_id)) with check (public.app_is_admin(company_id));

-- employees
create policy employees_select on public.employees for select to authenticated
  using (user_id = auth.uid() or public.app_can_supervise_branch(company_id, branch_id));
create policy employees_write on public.employees for all to authenticated
  using (public.app_is_admin(company_id)) with check (public.app_is_admin(company_id));

-- schedules
create policy schedules_select on public.schedules for select to authenticated
  using (company_id = public.app_user_company_id());
create policy schedules_write on public.schedules for all to authenticated
  using (public.app_is_admin(company_id)) with check (public.app_is_admin(company_id));

-- employee_schedules
create policy employee_schedules_select on public.employee_schedules for select to authenticated
  using (employee_id = public.app_my_employee_id() or public.app_has_role(company_id, array['admin','supervisor']::public.app_role[]));
create policy employee_schedules_write on public.employee_schedules for all to authenticated
  using (public.app_is_admin(company_id)) with check (public.app_is_admin(company_id));

-- geofences
create policy geofences_select on public.geofences for select to authenticated
  using (public.app_can_supervise_branch(company_id, branch_id));
create policy geofences_write on public.geofences for all to authenticated
  using (public.app_is_admin(company_id)) with check (public.app_is_admin(company_id));

-- qr_tokens: solo lectura para quien supervisa; emisión/revocación vía funciones
create policy qr_tokens_select on public.qr_tokens for select to authenticated
  using (public.app_can_supervise_branch(company_id, branch_id));

-- attendance_events: lectura propia o de supervisión; escritura SOLO vía funciones
create policy attendance_select on public.attendance_events for select to authenticated
  using (employee_id = public.app_my_employee_id() or public.app_can_supervise_branch(company_id, branch_id));

-- attendance_attempts: solo supervisión
create policy attempts_select on public.attendance_attempts for select to authenticated
  using (company_id is not null and public.app_can_supervise_branch(company_id, branch_id));

-- incidents
create policy incidents_select on public.incidents for select to authenticated
  using (employee_id = public.app_my_employee_id()
         or public.app_has_role(company_id, array['admin','supervisor']::public.app_role[]));
create policy incidents_update on public.incidents for update to authenticated
  using (public.app_has_role(company_id, array['admin','supervisor']::public.app_role[]))
  with check (public.app_has_role(company_id, array['admin','supervisor']::public.app_role[]));

-- audit_logs: solo administradores; escritura únicamente por triggers/funciones
create policy audit_select on public.audit_logs for select to authenticated
  using (company_id is not null and public.app_is_admin(company_id));

-- subscriptions
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (public.app_is_admin(company_id));

-- ---------------------------------------------------------------------
-- 9. Privilegios (defensa en profundidad además de RLS)
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke insert, update, delete on public.attendance_events, public.attendance_attempts,
  public.qr_tokens, public.audit_logs, public.subscriptions, public.companies
  from authenticated;
grant update (name, legal_name, tax_id, timezone_default, registration_method,
              gps_max_accuracy_m, gps_tolerance_m, qr_ttl_seconds)
  on public.companies to authenticated;
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated;
revoke insert, update, delete on public.incidents from authenticated;
grant update (status, resolution_note, resolved_by, resolved_at) on public.incidents to authenticated;
-- Baja lógica obligatoria: no se borran colaboradores ni sucursales desde el cliente.
revoke delete on public.employees, public.branches from authenticated;

-- ---------------------------------------------------------------------
-- 10. Funciones de negocio (RPC)
-- ---------------------------------------------------------------------

-- 10.1 Alta de empresa por el usuario que se registra (se vuelve administrador).
create or replace function public.fn_create_company(
  p_name text,
  p_branch_name text default 'Matriz',
  p_timezone text default 'America/Mexico_City',
  p_legal_name text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_company uuid;
  v_branch uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and company_id is not null) then
    raise exception 'user_already_has_company' using errcode = '23505';
  end if;

  insert into public.companies (name, legal_name, timezone_default)
  values (btrim(p_name), p_legal_name, p_timezone)
  returning id into v_company;

  insert into public.branches (company_id, name)
  values (v_company, coalesce(nullif(btrim(p_branch_name), ''), 'Matriz'))
  returning id into v_branch;

  update public.profiles set company_id = v_company where id = v_uid;

  insert into public.user_roles (user_id, company_id, role) values (v_uid, v_company, 'admin');
  insert into public.subscriptions (company_id) values (v_company);

  return v_company;
end $$;

-- 10.2 Emitir QR dinámico para una sucursal. Devuelve el token en claro UNA sola vez.
create or replace function public.fn_issue_qr(p_branch_id uuid)
returns table (qr_id uuid, token text, expires_at timestamptz)
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_company uuid;
  v_ttl integer;
  v_token text;
begin
  select b.company_id, c.qr_ttl_seconds into v_company, v_ttl
  from public.branches b join public.companies c on c.id = b.company_id
  where b.id = p_branch_id and b.status = 'active' and c.status = 'active';

  if v_company is null or not public.app_can_supervise_branch(v_company, p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  return query
  insert into public.qr_tokens (company_id, branch_id, token_hash, issued_by, expires_at)
  values (v_company, p_branch_id, extensions.digest(v_token, 'sha256'), auth.uid(),
          now() + make_interval(secs => v_ttl))
  returning qr_tokens.id, v_token, qr_tokens.expires_at;
end $$;

-- 10.3 Revocar QR
create or replace function public.fn_revoke_qr(p_qr_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_company uuid; v_branch uuid;
begin
  select company_id, branch_id into v_company, v_branch from public.qr_tokens where id = p_qr_id;
  if v_company is null or not public.app_can_supervise_branch(v_company, v_branch) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.qr_tokens set revoked_at = now() where id = p_qr_id and revoked_at is null;
end $$;

-- 10.4 Estado actual del colaborador autenticado (para la pantalla de inicio).
create or replace function public.fn_my_attendance_state()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_emp public.employees%rowtype;
  v_last public.attendance_events%rowtype;
  v_method public.registration_method;
  v_tz text;
  v_branch_name text;
  v_state text;
  v_allowed text[];
begin
  select * into v_emp from public.employees where user_id = auth.uid() and status = 'active';
  if v_emp.id is null then
    return jsonb_build_object('ok', false, 'code', 'no_employee');
  end if;

  select coalesce(b.registration_method, c.registration_method), coalesce(b.timezone, c.timezone_default), b.name
    into v_method, v_tz, v_branch_name
  from public.branches b join public.companies c on c.id = b.company_id
  where b.id = v_emp.branch_id;

  select * into v_last from public.attendance_events
  where employee_id = v_emp.id and status = 'accepted'
  order by server_timestamp desc, seq desc limit 1;

  v_state := case
    when v_last.id is null or v_last.event_type = 'check_out' then 'off'
    when v_last.event_type = 'break_start' then 'on_break'
    else 'working' end;

  v_allowed := case v_state
    when 'off' then array['check_in']
    when 'working' then array['break_start','check_out']
    else array['break_end'] end;

  return jsonb_build_object(
    'ok', true,
    'employee_id', v_emp.id,
    'employee_name', v_emp.full_name,
    'branch_id', v_emp.branch_id,
    'branch_name', v_branch_name,
    'timezone', v_tz,
    'method', v_method,
    'state', v_state,
    'allowed_actions', to_jsonb(v_allowed),
    'last_event', case when v_last.id is null then null else jsonb_build_object(
        'event_type', v_last.event_type,
        'server_timestamp', v_last.server_timestamp) end,
    'server_now', now()
  );
end $$;

-- 10.5 Registro de asistencia. Valida en el servidor, de forma atómica, lo siguiente:
--      identidad, empresa/sucursal activas, método (RN-09), GPS/geocerca, QR,
--      secuencia de jornada (RN-02..RN-04), duplicados e idempotencia.
--      Devuelve jsonb {ok, code, message, ...}. Los rechazos se registran en attendance_attempts.
create or replace function public.fn_register_attendance(
  p_event_type       public.attendance_event_type,
  p_idempotency_key  uuid,
  p_latitude         numeric default null,
  p_longitude        numeric default null,
  p_accuracy_m       numeric default null,
  p_qr_token         text default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid       uuid := auth.uid();
  v_emp       public.employees%rowtype;
  v_company   public.companies%rowtype;
  v_branch    public.branches%rowtype;
  v_method    public.registration_method;
  v_tz        text;
  v_existing  public.attendance_events%rowtype;
  v_last      public.attendance_event_type;
  v_state     text;
  v_distance  numeric;
  v_radius    integer;
  v_qr        public.qr_tokens%rowtype;
  v_event     public.attendance_events%rowtype;
  v_code      text;
  v_message   text;
  v_sched     public.schedules%rowtype;
  v_local     timestamp;
  v_late_min  numeric;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'code', 'not_authenticated',
      'message', 'Inicia sesión para registrar asistencia.');
  end if;
  if p_idempotency_key is null then
    return jsonb_build_object('ok', false, 'code', 'missing_idempotency_key',
      'message', 'Solicitud inválida.');
  end if;

  -- Bloquea la fila del colaborador para serializar registros concurrentes.
  select e.* into v_emp from public.employees e
  where e.user_id = v_uid and e.status = 'active'
  for update;

  if v_emp.id is null then
    insert into public.attendance_attempts (user_id, event_type, reason_code)
    values (v_uid, p_event_type, 'no_active_employee');
    return jsonb_build_object('ok', false, 'code', 'no_active_employee',
      'message', 'Tu cuenta no está vinculada a un colaborador activo.');
  end if;

  -- Idempotencia: el mismo intento reenviado devuelve el resultado original.
  select * into v_existing from public.attendance_events
  where employee_id = v_emp.id and idempotency_key = p_idempotency_key;
  if v_existing.id is not null then
    return jsonb_build_object('ok', true, 'code', 'replayed', 'event_id', v_existing.id,
      'event_type', v_existing.event_type, 'server_timestamp', v_existing.server_timestamp,
      'timezone', v_existing.timezone,
      'message', 'Asistencia registrada.');
  end if;

  select * into v_company from public.companies where id = v_emp.company_id;
  select * into v_branch  from public.branches  where id = v_emp.branch_id;

  if v_company.status <> 'active' or v_branch.status <> 'active' then
    v_code := 'company_or_branch_inactive';
    v_message := 'La empresa o sucursal no está activa.';
  end if;

  v_method := coalesce(v_branch.registration_method, v_company.registration_method);
  v_tz     := coalesce(v_branch.timezone, v_company.timezone_default);

  -- ---- Validación GPS ----
  if v_code is null and v_method in ('gps', 'gps_qr') then
    if p_latitude is null or p_longitude is null or p_accuracy_m is null
       or p_latitude not between -90 and 90 or p_longitude not between -180 and 180
       or p_accuracy_m < 0 then
      v_code := 'gps_required';
      v_message := 'Activa el permiso de ubicación para continuar.';
    elsif p_accuracy_m > v_company.gps_max_accuracy_m then
      v_code := 'gps_low_accuracy';
      v_message := 'La precisión de tu ubicación es insuficiente. Intenta en un lugar abierto.';
    else
      select g.radius_m, public.app_distance_m(p_latitude, p_longitude, g.center_lat, g.center_lng)
        into v_radius, v_distance
      from public.geofences g
      where g.branch_id = v_branch.id and g.active
      order by public.app_distance_m(p_latitude, p_longitude, g.center_lat, g.center_lng) - g.radius_m
      limit 1;

      if v_radius is null then
        v_code := 'no_geofence_configured';
        v_message := 'La sucursal no tiene un área autorizada configurada. Contacta a tu administrador.';
      elsif v_distance > v_radius + v_company.gps_tolerance_m then
        v_code := 'outside_geofence';
        v_message := 'No se pudo registrar: estás fuera del área autorizada.';
      end if;
    end if;
  end if;

  -- ---- Validación QR ----
  if v_code is null and v_method in ('qr', 'gps_qr') then
    if p_qr_token is null or length(p_qr_token) < 32 then
      v_code := 'qr_required';
      v_message := 'Escanea el código QR de tu sucursal.';
    else
      select * into v_qr from public.qr_tokens
      where token_hash = extensions.digest(p_qr_token, 'sha256');

      if v_qr.id is null then
        v_code := 'qr_not_found';
      elsif v_qr.company_id <> v_company.id or v_qr.branch_id <> v_branch.id then
        v_code := 'qr_other_branch';
      elsif v_qr.revoked_at is not null then
        v_code := 'qr_revoked';
      elsif v_qr.expires_at <= now() then
        v_code := 'qr_expired';
      end if;
      if v_code is not null then
        v_message := 'El código no es válido o ya venció. Solicita uno vigente.';
      end if;
    end if;
  end if;

  -- ---- Secuencia de jornada ----
  if v_code is null then
    select event_type into v_last from public.attendance_events
    where employee_id = v_emp.id and status = 'accepted'
    order by server_timestamp desc, seq desc limit 1;

    v_state := case
      when v_last is null or v_last = 'check_out' then 'off'
      when v_last = 'break_start' then 'on_break'
      else 'working' end;

    if not (
         (v_state = 'off'      and p_event_type = 'check_in')
      or (v_state = 'working'  and p_event_type in ('break_start', 'check_out'))
      or (v_state = 'on_break' and p_event_type = 'break_end')
    ) then
      if (v_state = 'working'  and p_event_type = 'check_in')
      or (v_state = 'on_break' and p_event_type = 'break_start') then
        v_code := 'duplicate_event';
        v_message := 'Este movimiento ya fue registrado.';
      else
        v_code := 'invalid_sequence';
        v_message := 'No es posible realizar este movimiento con el estado actual.';
      end if;
    end if;
  end if;

  -- ---- Rechazo: registrar intento sin coordenadas ----
  if v_code is not null then
    insert into public.attendance_attempts
      (company_id, branch_id, employee_id, user_id, event_type, method, reason_code, accuracy_m, distance_m)
    values
      (v_emp.company_id, v_emp.branch_id, v_emp.id, v_uid, p_event_type, v_method, v_code,
       p_accuracy_m, round(v_distance, 2));
    return jsonb_build_object('ok', false, 'code', v_code, 'message', v_message, 'method', v_method);
  end if;

  -- ---- Aceptación ----
  insert into public.attendance_events
    (company_id, branch_id, employee_id, event_type, timezone, method,
     latitude, longitude, accuracy_m, distance_m, qr_token_id, idempotency_key, created_by)
  values
    (v_emp.company_id, v_emp.branch_id, v_emp.id, p_event_type, v_tz, v_method::text::public.attendance_method,
     case when v_method in ('gps','gps_qr') then round(p_latitude, 6) end,
     case when v_method in ('gps','gps_qr') then round(p_longitude, 6) end,
     case when v_method in ('gps','gps_qr') then p_accuracy_m end,
     round(v_distance, 2),
     v_qr.id, p_idempotency_key, v_uid)
  returning * into v_event;

  -- ---- Incidencia por retardo (entrada posterior a inicio + tolerancia) ----
  if p_event_type = 'check_in' then
    v_local := v_event.server_timestamp at time zone v_tz;
    select s.* into v_sched
    from public.employee_schedules es
    join public.schedules s on s.id = es.schedule_id and s.active
    where es.employee_id = v_emp.id
      and es.effective_from <= v_local::date
      and (es.effective_to is null or es.effective_to >= v_local::date)
      and extract(isodow from v_local)::smallint = any (s.days_of_week)
    order by es.effective_from desc limit 1;

    -- Minutos transcurridos desde el inicio del turno, tolerando el cruce de medianoche (RN-08).
    if v_sched.id is not null then
      v_late_min := extract(epoch from (v_local::time - v_sched.start_time)) / 60;
      if v_late_min < 0 then v_late_min := v_late_min + 1440; end if;
    end if;
    if v_sched.id is not null
       and v_late_min > v_sched.tolerance_minutes
       and v_late_min < 360 then
      insert into public.incidents (company_id, employee_id, event_id, incident_date, type, detail)
      values (v_emp.company_id, v_emp.id, v_event.id, v_local::date, 'late',
              format('Entrada %s; horario %s con tolerancia de %s min',
                     to_char(v_local, 'HH24:MI'), to_char(v_sched.start_time, 'HH24:MI'),
                     v_sched.tolerance_minutes));
    end if;
  end if;

  return jsonb_build_object(
    'ok', true, 'code', 'accepted',
    'event_id', v_event.id,
    'event_type', v_event.event_type,
    'server_timestamp', v_event.server_timestamp,
    'timezone', v_tz,
    'local_time', to_char(v_event.server_timestamp at time zone v_tz, 'HH24:MI:SS'),
    'method', v_method,
    'message', format('Asistencia registrada a las %s.', to_char(v_event.server_timestamp at time zone v_tz, 'HH24:MI:SS'))
  );
end $$;

-- 10.6 Corrección autorizada (RN-07, RF-14). Nunca borra: anula o agrega con motivo y auditoría.
create or replace function public.fn_correct_attendance(
  p_action       text,                                  -- 'void' | 'add'
  p_reason       text,
  p_event_id     uuid default null,                     -- requerido para 'void'
  p_employee_id  uuid default null,                     -- requerido para 'add'
  p_event_type   public.attendance_event_type default null,
  p_timestamp    timestamptz default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_ev  public.attendance_events%rowtype;
  v_emp public.employees%rowtype;
  v_new uuid;
  v_tz  text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 10 then
    raise exception 'reason_required' using errcode = '22023',
      hint = 'El motivo debe tener al menos 10 caracteres.';
  end if;

  if p_action = 'void' then
    select * into v_ev from public.attendance_events where id = p_event_id for update;
    if v_ev.id is null or not public.app_can_supervise_branch(v_ev.company_id, v_ev.branch_id) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if v_ev.status = 'voided' then
      raise exception 'already_voided' using errcode = '22023';
    end if;
    update public.attendance_events
       set status = 'voided', voided_at = now(), voided_by = auth.uid(), void_reason = btrim(p_reason)
     where id = v_ev.id;
    insert into public.incidents (company_id, employee_id, event_id, type, status, detail, resolved_by, resolved_at)
    values (v_ev.company_id, v_ev.employee_id, v_ev.id, 'manual_correction', 'resolved',
            'Evento anulado: ' || btrim(p_reason), auth.uid(), now());
    return v_ev.id;

  elsif p_action = 'add' then
    select * into v_emp from public.employees where id = p_employee_id;
    if v_emp.id is null or not public.app_can_supervise_branch(v_emp.company_id, v_emp.branch_id) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if p_event_type is null or p_timestamp is null or p_timestamp > now() then
      raise exception 'invalid_manual_event' using errcode = '22023';
    end if;
    select coalesce(b.timezone, c.timezone_default) into v_tz
      from public.branches b join public.companies c on c.id = b.company_id where b.id = v_emp.branch_id;

    insert into public.attendance_events
      (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method, created_by, reason)
    values
      (v_emp.company_id, v_emp.branch_id, v_emp.id, p_event_type, p_timestamp, v_tz, 'manual', auth.uid(), btrim(p_reason))
    returning id into v_new;

    insert into public.audit_logs (company_id, actor_user_id, entity, entity_id, action, after_data)
    select v_emp.company_id, auth.uid(), 'attendance_events', v_new::text, 'manual_insert', to_jsonb(ae)
    from public.attendance_events ae where ae.id = v_new;

    insert into public.incidents (company_id, employee_id, event_id, type, status, detail, resolved_by, resolved_at)
    values (v_emp.company_id, v_emp.id, v_new, 'manual_correction', 'resolved',
            'Registro manual: ' || btrim(p_reason), auth.uid(), now());
    return v_new;
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;
end $$;

-- Permisos de ejecución
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.fn_create_company(text, text, text, text),
  public.fn_issue_qr(uuid),
  public.fn_revoke_qr(uuid),
  public.fn_my_attendance_state(),
  public.fn_register_attendance(public.attendance_event_type, uuid, numeric, numeric, numeric, text),
  public.fn_correct_attendance(text, text, uuid, uuid, public.attendance_event_type, timestamptz),
  public.app_user_company_id(),
  public.app_has_role(uuid, public.app_role[]),
  public.app_is_admin(uuid),
  public.app_can_supervise_branch(uuid, uuid),
  public.app_my_employee_id(),
  public.app_distance_m(numeric, numeric, numeric, numeric)
to authenticated;
