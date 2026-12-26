-- SOLO PARA PRUEBAS LOCALES CON POSTGRESQL "PURO" (sin Supabase CLI).
-- Imita lo mínimo de Supabase: esquema auth, auth.uid() y roles anon/authenticated/service_role.
-- NO ejecutar en el proyecto Supabase real.

do $$ begin create role anon nologin;          exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb default '{}'::jsonb,
  invited_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz
);

create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Supabase (proyectos nuevos, 2026) concede por defecto en public solo REFERENCES, TRIGGER
-- y TRUNCATE a anon/authenticated/service_role; NO concede SELECT/INSERT/UPDATE/DELETE.
-- Se replica aquí para que las pruebas locales fallen igual que la nube si falta un GRANT.
alter default privileges in schema public grant references, trigger, truncate on tables to anon, authenticated, service_role;

-- Supabase sí concede EXECUTE explícito a anon/authenticated en cada función nueva: «revoke ... from public» no basta.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

-- Mínimo de Supabase Storage (buckets, objects y foldername) para probar las políticas de storage.objects.
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text, owner uuid default auth.uid(), created_at timestamptz default now()
);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)]
$$;
grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated, service_role;
grant select on storage.buckets to authenticated, service_role;

-- Igual que en Supabase: los roles de la API pueden usar el esquema de extensiones (pgcrypto: digest).
create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated, service_role;
