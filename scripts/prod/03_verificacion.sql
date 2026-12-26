-- Solo lectura. Todas las filas deben decir OK después de aplicar 001–010.
select control, case when ok then 'OK' else 'FALLA' end as resultado from (values
  ('RLS activo en todas las tablas de public',
    not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p') and not relrowsecurity)),
  ('anon no lee ninguna tabla',
    not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and has_table_privilege('anon', oid, 'select'))),
  ('CURP sin lectura directa', not has_column_privilege('authenticated', 'public.employees', 'curp', 'select')),
  ('El resto de la ficha sí se lee', has_column_privilege('authenticated', 'public.employees', 'full_name', 'select')
    and has_column_privilege('authenticated', 'public.employees', 'job_title', 'select')),
  ('anon solo ejecuta las 2 funciones de la pantalla QR y el validador de CURP',
    (select array_agg(p.proname::text order by p.proname::text) from pg_proc p
      where p.pronamespace = 'public'::regnamespace and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e'))
      <@ array['app_is_valid_curp','fn_display_issue_qr','fn_pair_qr_display']),
  ('Funciones SECURITY DEFINER con search_path fijo',
    not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))),
  ('Registro sin conexión desactivado', not exists (select 1 from public.companies where offline_max_hours <> 0)
    and not has_column_privilege('authenticated', 'public.companies', 'offline_max_hours', 'update')),
  ('Una sola versión de fn_register_attendance',
    (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'fn_register_attendance') = 1),
  ('Supervisor ve la CURP de su alcance',
    pg_get_functiondef('public.fn_employee_curp(uuid)'::regprocedure) like '%app_can_supervise_employee%'),
  ('Nadie aprueba su propia asistencia',
    pg_get_functiondef('public.fn_decide_attendance_correction(uuid,boolean,text)'::regprocedure) like '%app_assert_not_self%'),
  ('Registro patronal editable por el administrador',
    has_column_privilege('authenticated', 'public.companies', 'employer_registration', 'update'))
) as v(control, ok) order by ok, control;
