-- 006 · Importación masiva de colaboradores (botón "Cargar lista de empleados").
-- El front lee el archivo (CSV/Excel) en el navegador y envía las filas como JSON.
-- Flujo recomendado: 1) llamar con p_dry_run = true y mostrar el resumen/errores por fila;
--                    2) tras confirmar, llamar con p_dry_run = false.
-- Columnas aceptadas por fila (claves JSON):
--   employee_code (obligatoria), full_name (obligatoria), email, branch (nombre de la sucursal;
--   opcional si la empresa tiene una sola), job_title, curp, work_mode (onsite|hybrid|remote o
--   presencial|hibrido|remoto), remote_days (arreglo [1,3] o texto "1,3"; 1=lunes ... 7=domingo)
-- Importar crea colaboradores SIN cuenta de acceso; invitarlos es un paso aparte.
-- Requiere 001 y 002.

create or replace function public.fn_import_employees(
  p_rows        jsonb,
  p_dry_run     boolean default true,
  p_source_name text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_company   uuid;
  v_row       jsonb;
  v_idx       integer := 0;
  v_results   jsonb := '[]'::jsonb;
  v_errs      text[];
  v_status    text;
  v_code      text;
  v_name      text;
  v_email     text;
  v_curp      text;
  v_title     text;
  v_mode      text;
  v_days      smallint[];
  v_branch    uuid;
  v_branch_txt text;
  v_branch_count integer;
  v_default_branch uuid;
  v_seen_codes text[] := '{}';
  v_seen_curps text[] := '{}';
  v_created   integer := 0;
  v_valid     integer := 0;
  v_skipped   integer := 0;
  v_failed    integer := 0;
  v_batch     uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;

  v_company := public.app_user_company_id();
  if v_company is null or not public.app_is_admin(v_company) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'invalid_payload' using errcode = '22023', hint = 'Envía una lista de filas.';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'invalid_row_count' using errcode = '22023', hint = 'Envía entre 1 y 500 filas por carga.';
  end if;

  select count(*), (array_agg(b.id order by b.created_at))[1]
    into v_branch_count, v_default_branch
    from public.branches b where b.company_id = v_company and b.status = 'active';

  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_idx := v_idx + 1;
    v_errs := '{}';
    v_status := null;
    v_branch := null;
    v_days := '{}';

    v_code  := btrim(coalesce(v_row->>'employee_code', ''));
    v_name  := btrim(coalesce(v_row->>'full_name', ''));
    v_email := nullif(lower(btrim(coalesce(v_row->>'email', ''))), '');
    v_curp  := nullif(upper(btrim(coalesce(v_row->>'curp', ''))), '');
    v_title := nullif(btrim(coalesce(v_row->>'job_title', '')), '');
    v_branch_txt := nullif(btrim(coalesce(v_row->>'branch', '')), '');

    v_mode := case lower(btrim(coalesce(v_row->>'work_mode', '')))
                when '' then 'onsite'
                when 'onsite' then 'onsite'     when 'presencial' then 'onsite'
                when 'hybrid' then 'hybrid'     when 'hibrido' then 'hybrid'   when 'híbrido' then 'hybrid'
                when 'remote' then 'remote'     when 'remoto' then 'remote'    when 'teletrabajo' then 'remote'
                else null end;

    -- Validaciones de campos
    if length(v_code) not between 1 and 40 then
      v_errs := array_append(v_errs, 'El código del colaborador debe tener entre 1 y 40 caracteres.');
    end if;
    if length(v_name) not between 2 and 160 then
      v_errs := array_append(v_errs, 'El nombre debe tener entre 2 y 160 caracteres.');
    end if;
    if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      v_errs := array_append(v_errs, 'El correo no es válido.');
    end if;
    if v_curp is not null and not public.app_is_valid_curp(v_curp) then
      v_errs := array_append(v_errs, 'La CURP no tiene un formato válido.');
    end if;
    if v_title is not null and length(v_title) not between 2 and 120 then
      v_errs := array_append(v_errs, 'El puesto debe tener entre 2 y 120 caracteres.');
    end if;
    if v_mode is null then
      v_errs := array_append(v_errs, 'La modalidad debe ser presencial, híbrido o remoto.');
      v_mode := 'onsite';
    end if;

    -- Días remotos (arreglo JSON o texto "1,3")
    begin
      if jsonb_typeof(v_row->'remote_days') = 'array' then
        select coalesce(array_agg(distinct t.x::smallint), '{}'::smallint[]) into v_days
          from jsonb_array_elements_text(v_row->'remote_days') as t(x);
      elsif nullif(btrim(coalesce(v_row->>'remote_days', '')), '') is not null then
        select coalesce(array_agg(distinct btrim(t.x)::smallint), '{}'::smallint[]) into v_days
          from unnest(string_to_array(v_row->>'remote_days', ',')) as t(x);
      end if;
      if exists (select 1 from unnest(v_days) d where d not between 1 and 7) then
        v_errs := array_append(v_errs, 'Los días remotos deben ser números del 1 al 7.');
        v_days := '{}';
      end if;
    exception when others then
      v_errs := array_append(v_errs, 'Los días remotos no son válidos (usa números del 1 al 7 separados por coma).');
      v_days := '{}';
    end;
    if v_mode = 'hybrid' and cardinality(v_days) = 0 then
      v_errs := array_append(v_errs, 'La modalidad híbrida requiere al menos un día remoto.');
    end if;
    if v_mode <> 'hybrid' then v_days := '{}'; end if;

    -- Sucursal
    if v_branch_txt is null then
      if v_branch_count = 1 then
        v_branch := v_default_branch;
      else
        v_errs := array_append(v_errs, 'Indica la sucursal.');
      end if;
    else
      select b.id into v_branch from public.branches b
       where b.company_id = v_company and b.status = 'active'
         and lower(btrim(b.name)) = lower(v_branch_txt) limit 1;
      if v_branch is null then
        v_errs := v_errs || format('Sucursal no encontrada: %s.', v_branch_txt);
      end if;
    end if;

    -- Duplicados dentro del archivo
    if v_code = any (v_seen_codes) then
      v_errs := array_append(v_errs, 'El código está repetido en el archivo.');
    end if;
    if v_curp is not null and v_curp = any (v_seen_curps) then
      v_errs := array_append(v_errs, 'La CURP está repetida en el archivo.');
    end if;
    if v_code <> '' then v_seen_codes := v_seen_codes || v_code; end if;
    if v_curp is not null then v_seen_curps := v_seen_curps || v_curp; end if;

    if cardinality(v_errs) > 0 then
      v_status := 'error';
    elsif exists (select 1 from public.employees e where e.company_id = v_company and e.employee_code = v_code) then
      v_status := 'omitido';
      v_errs := array['Ya existe un colaborador con ese código.'];
    elsif v_curp is not null and exists (
            select 1 from public.employees e
             where e.company_id = v_company and e.curp = v_curp and e.status = 'active') then
      v_status := 'omitido';
      v_errs := array['Ya existe un colaborador activo con esa CURP.'];
    elsif p_dry_run then
      v_status := 'valido';
    else
      begin
        insert into public.employees
          (company_id, branch_id, employee_code, full_name, email, curp, job_title, work_mode, remote_days)
        values
          (v_company, v_branch, v_code, v_name, v_email, v_curp, v_title, v_mode, v_days);
        v_status := 'creado';
      exception
        when unique_violation then
          v_status := 'omitido';
          v_errs := array['Ya existe un colaborador con ese código o CURP.'];
        when others then
          v_status := 'error';
          v_errs := array['No se pudo crear este colaborador.'];
      end;
    end if;

    if v_status = 'creado' then v_created := v_created + 1;
    elsif v_status = 'valido' then v_valid := v_valid + 1;
    elsif v_status = 'omitido' then v_skipped := v_skipped + 1;
    else v_failed := v_failed + 1; end if;

    v_results := v_results || jsonb_build_object(
      'fila', v_idx, 'codigo', v_code, 'nombre', v_name, 'estado', v_status, 'mensajes', to_jsonb(v_errs));
  end loop;

  if not p_dry_run then
    insert into public.employee_import_batches
      (company_id, created_by, source_name, total_rows, created_count, skipped_count, error_count, detail)
    values
      (v_company, auth.uid(), left(p_source_name, 200), v_idx, v_created, v_skipped, v_failed, v_results)
    returning id into v_batch;
  end if;

  return jsonb_build_object(
    'dry_run', p_dry_run,
    'lote_id', v_batch,
    'total', v_idx,
    'validos', v_valid,
    'creados', v_created,
    'omitidos', v_skipped,
    'errores', v_failed,
    'filas', v_results);
end $function$;

revoke all on function public.fn_import_employees(jsonb, boolean, text) from public, anon;
grant execute on function public.fn_import_employees(jsonb, boolean, text) to authenticated, service_role;
