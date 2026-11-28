-- Todas las funciones de public deben fijar search_path (lint 0011 de Supabase).
do $$
declare v_missing text;
begin
  select string_agg(p.proname, ', ' order by p.proname) into v_missing
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');
  assert v_missing is null, 'Funciones sin search_path fijo: ' || v_missing;
  raise notice 'OK 17 todas las funciones de public fijan search_path';
end $$;
