-- 003 · fn_register_attendance con registro sin conexión (p_captured_at) y teletrabajo.
-- Cambia la firma (agrega p_captured_at, opcional): se elimina la versión anterior para evitar
-- ambigüedad de sobrecarga en PostgREST. Las llamadas actuales (6 argumentos) siguen funcionando.
-- Requiere 001 y 002 aplicadas.

drop function if exists public.fn_register_attendance(
  public.attendance_event_type, uuid, numeric, numeric, numeric, text);

CREATE OR REPLACE FUNCTION public.fn_register_attendance(p_event_type attendance_event_type, p_idempotency_key uuid, p_latitude numeric DEFAULT NULL::numeric, p_longitude numeric DEFAULT NULL::numeric, p_accuracy_m numeric DEFAULT NULL::numeric, p_qr_token text DEFAULT NULL::text, p_captured_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid       uuid := auth.uid();
  v_emp       public.employees%rowtype;
  v_company   public.companies%rowtype;
  v_branch    public.branches%rowtype;
  v_method    public.registration_method;
  v_tz        text;
  v_tz_home   text;                                  -- [comisión] zona horaria de la sucursal
  v_comm      public.commissions%rowtype;            -- [comisión] comisión vigente (id nulo si no hay)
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
  v_ts        timestamptz;                           -- [offline] hora del evento (capturada o del servidor)
  v_origin    text := 'online';                      -- [offline] online | offline_sync
  v_remote    boolean := false;                      -- [teletrabajo] día remoto del colaborador
  v_att_method public.attendance_method;             -- método que se guarda en el evento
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

  v_tz_home := coalesce(v_branch.timezone, v_company.timezone_default);

  -- [offline] Hora del evento. Sin p_captured_at (o con diferencia de hasta 2 min) es la del servidor.
  -- Si el dispositivo capturó el registro sin conexión, se conserva su fecha y hora originales.
  v_ts := clock_timestamp();
  if p_captured_at is not null and v_code is null then
    if p_captured_at > v_ts + interval '2 minutes' then
      v_code := 'captured_in_future';
      v_message := 'La hora del registro es posterior a la hora actual. Revisa la fecha y hora de tu dispositivo.';
    elsif p_captured_at < v_ts - make_interval(hours => v_company.offline_max_hours) then
      v_code := 'captured_too_old';
      v_message := format('El registro sin conexión tiene más de %s horas. Pide a tu supervisor que lo capture como registro alternativo.',
                          v_company.offline_max_hours);
    elsif p_captured_at < v_ts - interval '2 minutes' then
      v_origin := 'offline_sync';
      v_ts := p_captured_at;
    end if;
  end if;

  -- [comisión] Comisión vigente: se valida contra el destino, solo GPS y zona horaria de la comisión.
  select * into v_comm from public.app_active_commission(v_emp.id, v_ts);

  -- [teletrabajo] Día remoto: todo el tiempo si work_mode = 'remote'; solo remote_days si es híbrido.
  -- Una comisión vigente tiene prioridad (se valida contra su destino).
  if v_comm.id is null and (
       v_emp.work_mode = 'remote'
       or (v_emp.work_mode = 'hybrid'
           and extract(isodow from (v_ts at time zone v_tz_home))::smallint = any (v_emp.remote_days))
     ) then
    v_remote := true;
  end if;

  if v_comm.id is not null then
    v_method := 'gps';
    v_tz     := v_comm.timezone;
  else
    v_method := coalesce(v_branch.registration_method, v_company.registration_method);
    v_tz     := v_tz_home;
    -- [offline] El QR vence en segundos y no se puede validar sin conexión: se exige GPS.
    if v_origin = 'offline_sync' and not v_remote then
      v_method := 'gps';
    end if;
  end if;

  v_att_method := case when v_remote then 'remote'::public.attendance_method
                       else v_method::text::public.attendance_method end;

  -- ---- Validación GPS ----
  if v_code is null and not v_remote and v_method in ('gps', 'gps_qr') then
    if p_latitude is null or p_longitude is null or p_accuracy_m is null
       or p_latitude not between -90 and 90 or p_longitude not between -180 and 180
       or p_accuracy_m < 0 then
      v_code := 'gps_required';
      v_message := 'Activa el permiso de ubicación para continuar.';
    elsif p_accuracy_m > v_company.gps_max_accuracy_m then
      v_code := 'gps_low_accuracy';
      v_message := 'La precisión de tu ubicación es insuficiente. Intenta en un lugar abierto.';
    else
      if v_comm.id is not null then
        -- [comisión] El destino sustituye a la geocerca de la sucursal.
        v_radius   := v_comm.radius_m;
        v_distance := public.app_distance_m(p_latitude, p_longitude, v_comm.dest_lat, v_comm.dest_lng);
      else
        select g.radius_m, public.app_distance_m(p_latitude, p_longitude, g.center_lat, g.center_lng)
          into v_radius, v_distance
        from public.geofences g
        where g.branch_id = v_branch.id and g.active
        order by public.app_distance_m(p_latitude, p_longitude, g.center_lat, g.center_lng) - g.radius_m
        limit 1;
      end if;

      if v_radius is null then
        v_code := 'no_geofence_configured';
        v_message := 'La sucursal no tiene un área autorizada configurada. Contacta a tu administrador.';
      elsif v_distance > v_radius + v_company.gps_tolerance_m then
        v_code := 'outside_geofence';
        if v_comm.id is not null then
          v_message := format('No se pudo registrar: estás fuera del destino de tu comisión (%s).', v_comm.destination_name);
        else
          v_message := 'No se pudo registrar: estás fuera del área autorizada.';
        end if;
      end if;
    end if;
  end if;

  -- ---- Validación QR ---- (con comisión vigente v_method es 'gps': no se exige)
  if v_code is null and not v_remote and v_method in ('qr', 'gps_qr') then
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

    -- [offline] Un registro capturado sin conexión solo puede ir después del último aceptado.
    if v_origin = 'offline_sync' and exists (
         select 1 from public.attendance_events x
          where x.employee_id = v_emp.id and x.status = 'accepted' and x.server_timestamp >= v_ts) then
      v_code := 'out_of_order';
      v_message := 'Hay registros posteriores a este. Sincroniza tus registros pendientes en orden.';
    end if;
  end if;

  if v_code is null then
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
  -- server_timestamp es la hora del evento (la capturada si vino de un registro sin conexión);
  -- received_at guarda cuándo llegó realmente al servidor. En teletrabajo no se guardan coordenadas.
  insert into public.attendance_events
    (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method, origin,
     latitude, longitude, accuracy_m, distance_m, qr_token_id, idempotency_key, created_by, commission_id)
  values
    (v_emp.company_id, v_emp.branch_id, v_emp.id, p_event_type, v_ts, v_tz, v_att_method, v_origin,
     case when not v_remote and v_method in ('gps','gps_qr') then round(p_latitude, 6) end,
     case when not v_remote and v_method in ('gps','gps_qr') then round(p_longitude, 6) end,
     case when not v_remote and v_method in ('gps','gps_qr') then p_accuracy_m end,
     round(v_distance, 2),
     v_qr.id, p_idempotency_key, v_uid, v_comm.id)
  returning * into v_event;

  -- [offline] Todo registro capturado sin conexión queda como incidencia abierta para revisión.
  if v_origin = 'offline_sync' then
    insert into public.incidents (company_id, employee_id, event_id, incident_date, type, detail)
    values (v_emp.company_id, v_emp.id, v_event.id, (v_ts at time zone v_tz_home)::date, 'offline_record',
            format('Registro sin conexión: capturado a las %s y recibido a las %s (hora de la sucursal).',
                   to_char(v_ts at time zone v_tz_home, 'DD/MM HH24:MI'),
                   to_char(v_event.received_at at time zone v_tz_home, 'DD/MM HH24:MI')));
  end if;

  -- ---- Incidencia por retardo (entrada posterior a inicio + tolerancia) ----
  -- El horario es de la sucursal: el retardo se calcula siempre en la zona horaria de la sucursal.
  if p_event_type = 'check_in' then
    v_local := v_event.server_timestamp at time zone v_tz_home;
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
    'method', case when v_remote then 'remote' else v_method::text end,
    'origin', v_origin,
    'commission_id', v_comm.id,
    'message', format('Asistencia registrada a las %s.', to_char(v_event.server_timestamp at time zone v_tz, 'HH24:MI:SS'))
  );
end $function$;

revoke all on function public.fn_register_attendance(
  public.attendance_event_type, uuid, numeric, numeric, numeric, text, timestamptz) from public, anon;
grant execute on function public.fn_register_attendance(
  public.attendance_event_type, uuid, numeric, numeric, numeric, text, timestamptz) to authenticated, service_role;

-- fn_correct_attendance: el alta manual queda con origin = 'manual' (misma firma, solo cambia el INSERT).
CREATE OR REPLACE FUNCTION public.fn_correct_attendance(p_action text, p_reason text, p_event_id uuid DEFAULT NULL::uuid, p_employee_id uuid DEFAULT NULL::uuid, p_event_type attendance_event_type DEFAULT NULL::attendance_event_type, p_timestamp timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method, origin, created_by, reason)
    values
      (v_emp.company_id, v_emp.branch_id, v_emp.id, p_event_type, p_timestamp, v_tz, 'manual', 'manual', auth.uid(), btrim(p_reason))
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
end $function$;
