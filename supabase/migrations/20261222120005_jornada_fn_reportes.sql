-- 005 · Reportes de jornada: horas ordinarias/extra, datos de identificación y exportación única.
-- No modifica fn_attendance_report (los reportes actuales siguen igual): la envuelve.
-- Requiere 001 a 004.

------------------------------------------------------------------------------
-- fn_jornada_report: reporte diario con CURP, puesto, modalidad, origen y horas ordinarias/extra.
-- SECURITY INVOKER: respeta RLS igual que fn_attendance_report.
--
-- Regla de horas (PENDIENTE de validar con contador/abogado laboral antes de producción):
--   tope legal diario: diurna 480 min, nocturna 420, mixta 450 (art. 61 LFT, DOF 1/05/2026)
--   límite ordinario = menor entre (duración neta del horario asignado) y el tope legal;
--     sin horario asignado se usa el tope legal diurno.
--   horas extra = trabajadas - límite, solo si superan companies.overtime_threshold_minutes;
--     si no, 0. Ordinarias = trabajadas - extra (siempre suman lo trabajado).
------------------------------------------------------------------------------
create or replace function public.fn_jornada_report(
  p_from        date,
  p_to          date,
  p_branch_id   uuid default null,
  p_employee_id uuid default null)
returns table (
  employee_id uuid, employee_code text, full_name text, curp text, job_title text,
  branch_id uuid, branch_name text, timezone text, work_date date,
  check_in_at timestamptz, break_start_at timestamptz, break_end_at timestamptz, check_out_at timestamptz,
  break_minutes integer, worked_minutes integer, late_minutes integer, is_late boolean, state text,
  method public.attendance_method, origin text, modality text, corrections integer,
  special_day text, special_label text, off_schedule boolean,
  commission_id uuid, commission_destination text,
  shift_type text, scheduled_minutes integer, ordinary_minutes integer, overtime_minutes integer)
language plpgsql
stable
set search_path to 'public'
as $function$
#variable_conflict use_column
begin
  return query
  select r.employee_id, r.employee_code, r.full_name, public.fn_employee_curp(r.employee_id), e.job_title,
         r.branch_id, r.branch_name, r.timezone, r.work_date,
         r.check_in_at, r.break_start_at, r.break_end_at, r.check_out_at,
         r.break_minutes, r.worked_minutes, r.late_minutes, r.is_late, r.state,
         r.method,
         case when r.method = 'manual' then 'manual' else coalesce(ci.origin, 'online') end,
         case when r.method = 'remote' then 'teletrabajo'
              when r.commission_id is not null then 'comision'
              else 'presencial' end,
         r.corrections, r.special_day, r.special_label, r.off_schedule,
         r.commission_id, r.commission_destination,
         sc.shift_type, sc.sched_min,
         case when r.worked_minutes is null then null else r.worked_minutes - ot.mins end,
         ot.mins
    from public.fn_attendance_report(p_from, p_to, p_branch_id, p_employee_id) r
    join public.employees e on e.id = r.employee_id
    join public.companies c on c.id = e.company_id
    left join lateral (
      select ae.origin
        from public.attendance_events ae
       where ae.employee_id = r.employee_id and ae.event_type = 'check_in'
         and ae.status = 'accepted' and ae.server_timestamp = r.check_in_at
       limit 1
    ) ci on true
    left join lateral (
      select s.shift_type,
             ((extract(epoch from (s.end_time - s.start_time)) / 60)::integer
               + case when s.crosses_midnight then 1440 else 0 end
               - s.break_minutes) as sched_min
        from public.employee_schedules es
        join public.schedules s on s.id = es.schedule_id
       where es.employee_id = r.employee_id
         and r.work_date >= es.effective_from
         and (es.effective_to is null or r.work_date <= es.effective_to)
         and s.active
         and extract(isodow from r.work_date)::smallint = any (s.days_of_week)
       order by es.effective_from desc
       limit 1
    ) sc on true
    left join lateral (
      select case coalesce(sc.shift_type, 'diurna')
               when 'nocturna' then 420 when 'mixta' then 450 else 480 end as legal
    ) lg on true
    left join lateral (
      select least(coalesce(sc.sched_min, lg.legal), lg.legal) as lim
    ) lm on true
    left join lateral (
      select case when r.worked_minutes is null then null
                  when r.worked_minutes - lm.lim > c.overtime_threshold_minutes then r.worked_minutes - lm.lim
                  else 0 end as mins
    ) ot on true
   order by r.full_name, r.work_date, r.check_in_at;
end $function$;

------------------------------------------------------------------------------
-- fn_jornada_export: documento único (JSON) del que se generan JSON, CSV, Excel y PDF.
-- SECURITY INVOKER: admin/supervisor ven lo de su alcance; el trabajador, solo lo suyo.
-- p_strict = true ("para autoridad"): falla si faltan datos obligatorios de identificación.
------------------------------------------------------------------------------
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

  if not public.app_is_admin(v_cid) then
    v_warn := v_warn || to_jsonb('La CURP solo la ve el administrador: para el reporte oficial completo descárgalo con ese rol.'::text);
  end if;

  for v_w in select * from jsonb_array_elements(v_workers) loop
    if v_w->>'curp' is null and public.app_is_admin(v_cid) then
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

------------------------------------------------------------------------------
-- fn_log_export: el front la llama tras generar un archivo (json, csv, xlsx, pdf) para dejar
-- constancia en audit_logs de qué se entregó, cuándo y quién.
------------------------------------------------------------------------------
create or replace function public.fn_log_export(
  p_format      text,
  p_from        date,
  p_to          date,
  p_branch_id   uuid default null,
  p_employee_id uuid default null,
  p_hash        text default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_cid uuid := public.app_user_company_id();
begin
  if auth.uid() is null or v_cid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_format is null or p_format not in ('json','csv','xlsx','pdf') then
    raise exception 'invalid_format' using errcode = '22023';
  end if;

  insert into public.audit_logs (company_id, actor_user_id, entity, entity_id, action, after_data)
  values (v_cid, auth.uid(), 'jornada_export', null, 'export',
          jsonb_build_object('formato', p_format, 'desde', p_from, 'hasta', p_to,
                             'sucursal', p_branch_id, 'colaborador', p_employee_id, 'hash', p_hash));
end $function$;

------------------------------------------------------------------------------
-- Permisos
------------------------------------------------------------------------------
revoke all on function public.fn_jornada_report(date, date, uuid, uuid) from public, anon;
grant execute on function public.fn_jornada_report(date, date, uuid, uuid) to authenticated, service_role;

revoke all on function public.fn_jornada_export(date, date, uuid, uuid, boolean) from public, anon;
grant execute on function public.fn_jornada_export(date, date, uuid, uuid, boolean) to authenticated, service_role;

revoke all on function public.fn_log_export(text, date, date, uuid, uuid, text) from public, anon;
grant execute on function public.fn_log_export(text, date, date, uuid, uuid, text) to authenticated, service_role;
