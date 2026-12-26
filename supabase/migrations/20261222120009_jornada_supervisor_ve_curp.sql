-- 009: el supervisor ve la CURP (solo lectura) de los colaboradores de su alcance.
-- Antes: solo el administrador y el propio colaborador. Ahora también quien supervisa a esa persona
-- (app_can_supervise_employee: toda la empresa o su sucursal). Escritura: sigue siendo solo del administrador
-- (employees_write exige app_is_admin). La columna curp sigue SIN permiso de lectura directa; se lee con la función.

create or replace function public.fn_employee_curp(p_employee_id uuid)
returns text
language sql
stable
security definer
set search_path to 'public'
as $function$
  select e.curp
    from public.employees e
   where e.id = p_employee_id
     and (public.app_is_admin(e.company_id)
          or e.user_id = auth.uid()
          or public.app_can_supervise_employee(e.company_id, e.id));
$function$;

revoke all on function public.fn_employee_curp(uuid) from public, anon;
grant execute on function public.fn_employee_curp(uuid) to authenticated, service_role;

-- El reporte oficial ya no avisa que "la CURP solo la ve el administrador": el supervisor la recibe de su alcance
-- y, en modo estricto, también se exige que no falte.
create or replace function public.fn_jornada_export(
  p_from        date,
  p_to          date,
  p_branch_id   uuid default null,
  p_employee_id uuid default null,
  p_strict      boolean default false)
returns jsonb
language plpgsql
stable
set search_path to 'public', 'extensions'
as $function$
declare
  v_cid     uuid := public.app_user_company_id();
  v_company public.companies%rowtype;
  v_workers jsonb;
  v_warn    jsonb := '[]'::jsonb;
  v_w       jsonb;
  v_hash    text;
begin
  if auth.uid() is null or v_cid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_company from public.companies where id = v_cid;

  if nullif(btrim(coalesce(v_company.legal_name, '')), '') is null then
    v_warn := v_warn || to_jsonb('Falta la razón social de la empresa.'::text);
  end if;
  if nullif(btrim(coalesce(v_company.tax_id, '')), '') is null
     and nullif(btrim(coalesce(v_company.employer_registration, '')), '') is null then
    v_warn := v_warn || to_jsonb('Falta el RFC o el registro patronal de la empresa.'::text);
  end if;

  with rep as (
    select * from public.fn_jornada_report(p_from, p_to, p_branch_id, p_employee_id)
  ), inc as (
    select i.employee_id, i.incident_date, jsonb_agg(i.type order by i.created_at) as types
      from public.incidents i
     where i.company_id = v_cid and i.incident_date between p_from and p_to
     group by i.employee_id, i.incident_date
  )
  select coalesce(jsonb_agg(t.w order by t.w->>'nombre'), '[]'::jsonb) into v_workers
    from (
      select jsonb_build_object(
               'codigo', r.employee_code,
               'nombre', r.full_name,
               'curp',   r.curp,
               'puesto', r.job_title,
               'totales', jsonb_build_object(
                  'dias', count(*),
                  'min_trabajados', coalesce(sum(r.worked_minutes), 0),
                  'min_ordinarios', coalesce(sum(r.ordinary_minutes), 0),
                  'min_extra',      coalesce(sum(r.overtime_minutes), 0),
                  'retardos',       count(*) filter (where r.is_late)),
               'registros', jsonb_agg(jsonb_build_object(
                  'fecha', r.work_date,
                  'centro_trabajo', r.branch_name,
                  'zona_horaria', r.timezone,
                  'inicio', r.check_in_at,
                  'inicio_local', to_char(r.check_in_at at time zone r.timezone, 'YYYY-MM-DD"T"HH24:MI:SS'),
                  'descanso_inicio_local', to_char(r.break_start_at at time zone r.timezone, 'YYYY-MM-DD"T"HH24:MI:SS'),
                  'descanso_fin_local', to_char(r.break_end_at at time zone r.timezone, 'YYYY-MM-DD"T"HH24:MI:SS'),
                  'fin', r.check_out_at,
                  'fin_local', to_char(r.check_out_at at time zone r.timezone, 'YYYY-MM-DD"T"HH24:MI:SS'),
                  'descansos_min', r.break_minutes,
                  'min_trabajados', r.worked_minutes,
                  'min_ordinarios', r.ordinary_minutes,
                  'min_extra', r.overtime_minutes,
                  'min_retardo', r.late_minutes,
                  'estado', r.state,
                  'modalidad', r.modality,
                  'metodo', r.method,
                  'origen', r.origin,
                  'incidencias', coalesce(inc.types, '[]'::jsonb),
                  'correcciones', r.corrections
               ) order by r.work_date, r.check_in_at)
             ) as w
        from rep r
        left join inc on inc.employee_id = r.employee_id and inc.incident_date = r.work_date
       group by r.employee_id, r.employee_code, r.full_name, r.curp, r.job_title
    ) t;

  for v_w in select * from jsonb_array_elements(v_workers) loop
    if v_w->>'curp' is null then
      v_warn := v_warn || to_jsonb('Falta la CURP de ' || (v_w->>'nombre'));
    end if;
    if v_w->>'puesto' is null then
      v_warn := v_warn || to_jsonb('Falta el puesto de ' || (v_w->>'nombre'));
    end if;
  end loop;

  if p_strict and jsonb_array_length(v_warn) > 0 then
    raise exception 'incomplete_identification_data' using errcode = '22023', detail = v_warn::text,
      hint = 'Completa los datos faltantes antes de exportar para la autoridad.';
  end if;

  v_hash := encode(extensions.digest(convert_to(v_workers::text, 'UTF8'), 'sha256'), 'hex');

  return jsonb_build_object(
    'formato', 'registro-jornada/1.0',
    'generado_en', now(),
    'generado_por', auth.uid(),
    'periodo', jsonb_build_object('desde', p_from, 'hasta', p_to),
    'empleador', jsonb_build_object(
        'nombre_comercial', v_company.name,
        'razon_social', v_company.legal_name,
        'rfc', v_company.tax_id,
        'registro_patronal', v_company.employer_registration),
    'trabajadores', v_workers,
    'advertencias', v_warn,
    'integridad', jsonb_build_object('algoritmo', 'sha256', 'hash', v_hash)
  );
end $function$;

revoke all on function public.fn_jornada_export(date, date, uuid, uuid, boolean) from public, anon;
grant execute on function public.fn_jornada_export(date, date, uuid, uuid, boolean) to authenticated, service_role;
