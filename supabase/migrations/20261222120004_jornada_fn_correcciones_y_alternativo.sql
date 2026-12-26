-- 004 · Solicitudes de corrección del trabajador y registro alternativo capturado por supervisor.
-- Requiere 001, 002 y 003.

------------------------------------------------------------------------------
-- El trabajador pide una aclaración/corrección dentro de los 15 días siguientes al registro.
------------------------------------------------------------------------------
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

------------------------------------------------------------------------------
-- El supervisor resuelve la solicitud. Al aprobar 'void' o 'add' reutiliza fn_correct_attendance,
-- así la anulación / alta manual conserva exactamente la misma trazabilidad.
------------------------------------------------------------------------------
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

------------------------------------------------------------------------------
-- Registro alternativo: el supervisor captura un registro que no se pudo hacer por falla de
-- red, energía o dispositivo, conservando la fecha y hora originales (Séptima disposición).
------------------------------------------------------------------------------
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

------------------------------------------------------------------------------
-- Permisos: solo usuarios con sesión
------------------------------------------------------------------------------
revoke all on function public.fn_request_attendance_correction(date, text, text, uuid, public.attendance_event_type, timestamptz) from public, anon;
grant execute on function public.fn_request_attendance_correction(date, text, text, uuid, public.attendance_event_type, timestamptz) to authenticated, service_role;

revoke all on function public.fn_decide_attendance_correction(uuid, boolean, text) from public, anon;
grant execute on function public.fn_decide_attendance_correction(uuid, boolean, text) to authenticated, service_role;

revoke all on function public.fn_register_alternative_attendance(uuid, public.attendance_event_type, timestamptz, text, text) from public, anon;
grant execute on function public.fn_register_alternative_attendance(uuid, public.attendance_event_type, timestamptz, text, text) to authenticated, service_role;
