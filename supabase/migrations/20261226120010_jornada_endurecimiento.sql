-- 010 · Endurecimiento de seguridad previo a producción (26-dic-2026).
--  1. Registro sin conexión DESACTIVADO (decisión del dueño): el colaborador ya no puede llamar a la API con
--     una hora pasada (p_captured_at) y quedar con esa hora. La hora oficial es siempre la del servidor (RN-05).
--     offline_max_hours = 0 significa «desactivado»; el cliente no puede cambiar esa columna.
--  2. Un supervisor no puede corregir, aprobar ni capturar SU PROPIA asistencia; lo hace un administrador
--     u otro supervisor. El administrador conserva la facultad (puede ser el único) y queda en auditoría.
--  3. fn_log_export: solo administrador/supervisor y con formato de huella válido (no se falsea la bitácora).
--  4. Tope de 20 solicitudes de corrección pendientes por colaborador.
--  5. fn_jornada_report: el registro alterno sale como «alterno»; antes se confundía con una corrección manual.
--  6. fn_my_attendance_state: indica si hoy es día de teletrabajo, para no pedir ubicación ni QR en casa.
--  7. Funciones internas de horarios por día: sin ejecución directa para anon ni authenticated.
-- Mismas firmas y permisos; no borra ni altera registros existentes.

alter table public.companies drop constraint companies_offline_max_hours_check;
alter table public.companies alter column offline_max_hours set default 0;
update public.companies set offline_max_hours = 0 where offline_max_hours <> 0;
alter table public.companies add constraint companies_offline_max_hours_check
  check (offline_max_hours between 0 and 168);

create or replace function public.app_assert_not_self(p_company uuid, p_employee uuid)
returns void
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if p_employee = public.app_my_employee_id() and not public.app_is_admin(p_company) then
    raise exception 'self_action_forbidden' using errcode = '42501',
      hint = 'No puedes corregir ni aprobar tu propia asistencia. Pídeselo a un administrador u otro supervisor.';
  end if;
end $function$;
revoke all on function public.app_assert_not_self(uuid, uuid) from public, anon, authenticated;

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
    elsif v_company.offline_max_hours = 0 and p_captured_at < v_ts - interval '2 minutes' then
      -- Registro sin conexión desactivado: nadie puede mandar una hora propia ya pasada.
      v_code := 'offline_disabled';
      v_message := 'El registro sin conexión no está disponible. Pide a tu supervisor que lo capture como registro alterno.';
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
    perform public.app_assert_not_self(v_ev.company_id, v_ev.employee_id);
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
    perform public.app_assert_not_self(v_emp.company_id, v_emp.id);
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

create or replace function public.fn_decide_attendance_correction(
  p_id      uuid,
  p_approve boolean,
  p_note    text default null)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_req    public.attendance_correction_requests%rowtype;
  v_result uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_approve is null then raise exception 'invalid_decision' using errcode = '22023'; end if;

  select * into v_req from public.attendance_correction_requests where id = p_id for update;
  if v_req.id is null or not public.app_can_supervise_employee(v_req.company_id, v_req.employee_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform public.app_assert_not_self(v_req.company_id, v_req.employee_id);
  if v_req.status <> 'pending' then
    raise exception 'already_decided' using errcode = '22023';
  end if;
  if not p_approve and (p_note is null or length(btrim(p_note)) < 10) then
    raise exception 'note_required' using errcode = '22023',
      hint = 'Explica el motivo del rechazo (mínimo 10 caracteres).';
  end if;

  if p_approve then
    if v_req.kind = 'void' then
      perform public.fn_correct_attendance(
        p_action => 'void',
        p_reason => 'Solicitud del trabajador: ' || v_req.reason,
        p_event_id => v_req.event_id);
      v_result := v_req.event_id;
    elsif v_req.kind = 'add' then
      v_result := public.fn_correct_attendance(
        p_action => 'add',
        p_reason => 'Solicitud del trabajador: ' || v_req.reason,
        p_employee_id => v_req.employee_id,
        p_event_type => v_req.proposed_event_type,
        p_timestamp => v_req.proposed_timestamp);
    end if;
  end if;

  update public.attendance_correction_requests
     set status = (case when p_approve then 'approved' else 'rejected' end)::public.correction_request_status,
         decided_by = auth.uid(),
         decided_at = now(),
         decision_note = nullif(btrim(coalesce(p_note, '')), ''),
         resulting_event_id = v_result
   where id = v_req.id;

  return v_req.id;
end $function$;

create or replace function public.fn_register_alternative_attendance(
  p_employee_id uuid,
  p_event_type  public.attendance_event_type,
  p_timestamp   timestamptz,
  p_alt_reason  text,
  p_note        text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_emp   public.employees%rowtype;
  v_tz    text;
  v_new   uuid;
  v_label text;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;

  if p_alt_reason is null or p_alt_reason not in ('no_network','no_power','device_failure') then
    raise exception 'invalid_alt_reason' using errcode = '22023',
      hint = 'Elige: sin red, sin energía o falla del dispositivo.';
  end if;
  if p_note is null or length(btrim(p_note)) < 10 then
    raise exception 'reason_required' using errcode = '22023',
      hint = 'Describe lo ocurrido (mínimo 10 caracteres).';
  end if;

  select * into v_emp from public.employees where id = p_employee_id;
  if v_emp.id is null or not public.app_can_supervise_branch(v_emp.company_id, v_emp.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  perform public.app_assert_not_self(v_emp.company_id, v_emp.id);

  if p_event_type is null or p_timestamp is null
     or p_timestamp > now() or p_timestamp < now() - interval '31 days' then
    raise exception 'invalid_alternative_event' using errcode = '22023',
      hint = 'La fecha debe estar en los últimos 31 días y no ser futura.';
  end if;

  select coalesce(b.timezone, c.timezone_default) into v_tz
    from public.branches b join public.companies c on c.id = b.company_id
   where b.id = v_emp.branch_id;

  insert into public.attendance_events
    (company_id, branch_id, employee_id, event_type, server_timestamp, timezone, method, origin, alt_reason,
     created_by, reason)
  values
    (v_emp.company_id, v_emp.branch_id, v_emp.id, p_event_type, p_timestamp, v_tz, 'manual', 'alternative',
     p_alt_reason, auth.uid(), btrim(p_note))
  returning id into v_new;

  v_label := case p_alt_reason when 'no_network' then 'sin red'
                               when 'no_power' then 'sin energía'
                               else 'falla del dispositivo' end;

  insert into public.audit_logs (company_id, actor_user_id, entity, entity_id, action, after_data)
  select v_emp.company_id, auth.uid(), 'attendance_events', v_new::text, 'alternative_insert', to_jsonb(ae)
    from public.attendance_events ae where ae.id = v_new;

  insert into public.incidents (company_id, employee_id, event_id, type, status, detail, resolved_by, resolved_at)
  values (v_emp.company_id, v_emp.id, v_new, 'manual_correction', 'resolved',
          'Registro alternativo (' || v_label || '): ' || btrim(p_note), auth.uid(), now());

  return v_new;
end $function$;

create or replace function public.fn_request_attendance_correction(
  p_work_date  date,
  p_kind       text,
  p_reason     text,
  p_event_id   uuid default null,
  p_event_type public.attendance_event_type default null,
  p_timestamp  timestamptz default null)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_emp   public.employees%rowtype;
  v_ev    public.attendance_events%rowtype;
  v_tz    text;
  v_today date;
  v_id    uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;

  select * into v_emp from public.employees e where e.user_id = auth.uid() and e.status = 'active';
  if v_emp.id is null then
    raise exception 'no_active_employee' using errcode = '42501',
      hint = 'Tu cuenta no está vinculada a un colaborador activo.';
  end if;

  if p_kind is null or p_kind not in ('clarify','void','add') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if p_reason is null or length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'reason_required' using errcode = '22023',
      hint = 'Explica el motivo (entre 10 y 500 caracteres).';
  end if;

  select coalesce(b.timezone, c.timezone_default) into v_tz
    from public.branches b join public.companies c on c.id = b.company_id
   where b.id = v_emp.branch_id;
  v_today := (now() at time zone v_tz)::date;

  -- Sexta disposición: hasta 15 días después del registro.
  if p_work_date is null or p_work_date > v_today or p_work_date < v_today - 15 then
    raise exception 'outside_correction_window' using errcode = '22023',
      hint = 'Solo puedes pedir correcciones de los últimos 15 días.';
  end if;

  if p_kind = 'void' and p_event_id is null then
    raise exception 'event_required' using errcode = '22023',
      hint = 'Elige el registro que quieres anular.';
  end if;

  if p_event_id is not null then
    select * into v_ev from public.attendance_events
     where id = p_event_id and employee_id = v_emp.id and status = 'accepted';
    if v_ev.id is null then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if (v_ev.server_timestamp at time zone v_ev.timezone)::date <> p_work_date then
      raise exception 'invalid_event_date' using errcode = '22023',
        hint = 'El registro no corresponde a la fecha indicada.';
    end if;
  end if;

  if p_kind = 'add' then
    if p_event_type is null or p_timestamp is null or p_timestamp > now()
       or (p_timestamp at time zone v_tz)::date <> p_work_date then
      raise exception 'invalid_proposed_event' using errcode = '22023',
        hint = 'Indica el tipo de movimiento y una hora de la fecha elegida que no sea futura.';
    end if;
  end if;

  -- Tope de solicitudes sin resolver: evita saturar la bandeja del supervisor.
  if (select count(*) from public.attendance_correction_requests q
       where q.employee_id = v_emp.id and q.status = 'pending') >= 20 then
    raise exception 'too_many_pending' using errcode = '54000',
      hint = 'Tienes 20 solicitudes sin resolver. Espera la respuesta de tu supervisor.';
  end if;

  insert into public.attendance_correction_requests
    (company_id, employee_id, event_id, work_date, kind, proposed_event_type, proposed_timestamp, reason)
  values
    (v_emp.company_id, v_emp.id, p_event_id, p_work_date, p_kind,
     case when p_kind = 'add' then p_event_type end,
     case when p_kind = 'add' then p_timestamp end,
     btrim(p_reason))
  returning id into v_id;

  return v_id;
exception when unique_violation then
  raise exception 'request_already_pending' using errcode = '23505',
    hint = 'Ya hay una solicitud pendiente para ese registro.';
end $function$;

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
  if not public.app_has_role(v_cid, array['admin','supervisor']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_format is null or p_format not in ('json','csv','xlsx','pdf') then
    raise exception 'invalid_format' using errcode = '22023';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'invalid_range' using errcode = '22023';
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_hash' using errcode = '22023';
  end if;

  insert into public.audit_logs (company_id, actor_user_id, entity, entity_id, action, after_data)
  values (v_cid, auth.uid(), 'jornada_export', null, 'export',
          jsonb_build_object('formato', p_format, 'desde', p_from, 'hasta', p_to,
                             'sucursal', p_branch_id, 'colaborador', p_employee_id, 'hash', p_hash));
end $function$;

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
         case when ci.origin = 'alternative' then 'alternative'
              when r.method = 'manual' then 'manual' else coalesce(ci.origin, 'online') end,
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

create or replace function public.fn_my_attendance_state()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_emp public.employees%rowtype;
  v_last public.attendance_events%rowtype;
  v_comm public.commissions%rowtype;
  v_method public.registration_method;
  v_tz text;
  v_branch_name text;
  v_state text;
  v_allowed text[];
  v_commission jsonb := null;
  v_remote boolean := false;
begin
  select * into v_emp from public.employees where user_id = auth.uid() and status = 'active';
  if v_emp.id is null then
    return jsonb_build_object('ok', false, 'code', 'no_employee');
  end if;

  select coalesce(b.registration_method, c.registration_method), coalesce(b.timezone, c.timezone_default), b.name
    into v_method, v_tz, v_branch_name
  from public.branches b join public.companies c on c.id = b.company_id
  where b.id = v_emp.branch_id;

  -- [comisión] Con comisión vigente el registro es solo GPS contra el destino, en su zona horaria.
  select * into v_comm from public.app_active_commission(v_emp.id, now());
  if v_comm.id is not null then
    v_method := 'gps';
    v_tz := v_comm.timezone;
    v_commission := jsonb_build_object(
      'id', v_comm.id,
      'destination_name', v_comm.destination_name,
      'dest_lat', v_comm.dest_lat,
      'dest_lng', v_comm.dest_lng,
      'radius_m', v_comm.radius_m,
      'timezone', v_comm.timezone,
      'starts_on', v_comm.starts_on,
      'ends_on', v_comm.ends_on,
      'arrived', exists (select 1 from public.attendance_events ev
                          where ev.commission_id = v_comm.id and ev.event_type = 'check_in'
                            and ev.status = 'accepted'));
  end if;

  -- [teletrabajo] Misma regla que fn_register_attendance: hoy no se pide ubicación ni QR (una comisión tiene prioridad).
  v_remote := v_comm.id is null and (
    v_emp.work_mode = 'remote'
    or (v_emp.work_mode = 'hybrid' and extract(isodow from (now() at time zone v_tz))::smallint = any (v_emp.remote_days)));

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
    'remote_today', v_remote,
    'state', v_state,
    'allowed_actions', to_jsonb(v_allowed),
    'last_event', case when v_last.id is null then null else jsonb_build_object(
        'event_type', v_last.event_type,
        'server_timestamp', v_last.server_timestamp) end,
    'commission', v_commission,
    'server_now', now()
  );
end $$;

revoke all on function public.fn_schedule_assignment_conflict(uuid, uuid, date, date, uuid) from public, anon, authenticated;
revoke all on function public.tg_employee_schedule_no_overlap() from public, anon, authenticated;
revoke all on function public.tg_schedule_days_no_overlap() from public, anon, authenticated;
