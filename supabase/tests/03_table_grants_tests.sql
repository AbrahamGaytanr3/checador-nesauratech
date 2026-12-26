-- Caso 18: matriz de permisos de tabla (no depende de los valores por defecto de Supabase).
do $$
declare
  r record;
  v_errors text := '';
  -- tabla → operaciones que authenticated DEBE tener (el resto NO)
  v_expected jsonb := '{
    "companies":          ["select"],
    "branches":           ["select","insert","update"],
    "profiles":           ["select"],
    "user_roles":         ["select","insert","update","delete"],
    "employees":          ["insert","update"],
    "schedules":          ["select","insert","update","delete"],
    "employee_schedules": ["select","insert","update","delete"],
    "geofences":          ["select","insert","update","delete"],
    "qr_tokens":          ["select"],
    "attendance_events":  ["select"],
    "attendance_attempts":["select"],
    "incidents":          ["select"],
    "audit_logs":         ["select"],
    "subscriptions":      ["select"],
    "absences":           ["select"],
    "branch_holidays":    ["select"],
    "commissions":        ["select"],
    "qr_displays":        ["select"],
    "attendance_correction_requests": ["select"],
    "employee_import_batches":        ["select"]
  }';
  v_op text;
  v_has boolean;
begin
  for r in select c.oid, c.relname from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' loop
    if not v_expected ? r.relname then
      v_errors := v_errors || format(' tabla nueva sin matriz de permisos: %s;', r.relname);
      continue;
    end if;
    foreach v_op in array array['select','insert','update','delete','truncate'] loop
      v_has := has_table_privilege('authenticated', r.oid, v_op);
      if v_has <> (v_expected->r.relname ? v_op) then
        v_errors := v_errors || format(' authenticated %s %s=%s;', r.relname, v_op, v_has);
      end if;
      if has_table_privilege('anon', r.oid, v_op) then
        v_errors := v_errors || format(' anon tiene %s en %s;', v_op, r.relname);
      end if;
    end loop;
  end loop;
  -- UPDATE por columna que la app necesita
  if not has_column_privilege('authenticated', 'public.companies', 'name', 'update')
     or not has_column_privilege('authenticated', 'public.companies', 'timezone_default', 'update')
     or has_column_privilege('authenticated', 'public.companies', 'status', 'update') then
    v_errors := v_errors || ' permisos por columna de companies incorrectos;';
  end if;
  if not has_column_privilege('authenticated', 'public.profiles', 'full_name', 'update')
     or has_column_privilege('authenticated', 'public.profiles', 'company_id', 'update') then
    v_errors := v_errors || ' permisos por columna de profiles incorrectos;';
  end if;
  -- employees: SELECT solo por columna y SIN la CURP (se lee con fn_employee_curp: admin, su supervisor o la propia persona).
  if has_table_privilege('authenticated', 'public.employees', 'select')
     or has_column_privilege('authenticated', 'public.employees', 'curp', 'select')
     or not has_column_privilege('authenticated', 'public.employees', 'full_name', 'select')
     or not has_column_privilege('authenticated', 'public.employees', 'job_title', 'select') then
    v_errors := v_errors || ' permisos por columna de employees incorrectos (la CURP no debe ser legible directo);';
  end if;
  assert v_errors = '', 'Permisos de tabla incorrectos:' || v_errors;
  raise notice 'OK 18 matriz de permisos de tabla (authenticated/anon) correcta';
end $$;
