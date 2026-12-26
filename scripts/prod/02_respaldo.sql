-- Copia de seguridad ANTES de migrar: esquema privado con todas las tablas de public y el código de sus funciones.
-- El esquema no queda expuesto en la API y anon/authenticated no tienen acceso. No sustituye al backup de Supabase
-- (no incluye auth.users ni los PDF de Storage, que esta migración no toca). Si el esquema ya existe, falla y no pisa nada.
do $$
declare t text; n bigint; m bigint;
begin
  create schema respaldo_pre_jornada;
  revoke all on schema respaldo_pre_jornada from public, anon, authenticated;
  for t in select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname loop
    execute format('create table respaldo_pre_jornada.%I as table public.%I', t, t);
    execute format('alter table respaldo_pre_jornada.%I enable row level security', t);
    execute format('select count(*) from public.%I', t) into n;
    execute format('select count(*) from respaldo_pre_jornada.%I', t) into m;
    if n <> m then raise exception 'Respaldo incompleto en %: % de %', t, m, n; end if;
  end loop;
  create table respaldo_pre_jornada._funciones as
    select p.oid::regprocedure::text as firma, pg_get_functiondef(p.oid) as definicion, p.proacl::text as permisos
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e');
  create table respaldo_pre_jornada._politicas as select * from pg_policies where schemaname = 'public';
  revoke all on all tables in schema respaldo_pre_jornada from public, anon, authenticated;
end $$;
select (select count(*) from pg_class where relnamespace = 'respaldo_pre_jornada'::regnamespace and relkind = 'r') as tablas_respaldadas,
       (select count(*) from respaldo_pre_jornada._funciones) as funciones_respaldadas;
