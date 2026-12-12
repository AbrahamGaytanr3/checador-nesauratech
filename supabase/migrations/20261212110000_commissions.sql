-- =====================================================================
-- Etapa 11: comisiones (personal que trabaja temporalmente fuera de su sucursal).
-- Spec: prompts/12_comisiones_personal_campo.md (reglas A, B y C confirmadas por el dueño el 12-dic-2026).
--
--  * Una comisión asigna a un colaborador un destino (punto + radio), una zona horaria y fechas.
--  * Regla C: mientras la comisión está vigente, TODA marcación se valida contra el destino.
--  * Regla B: durante la comisión no se exige el QR de la sucursal (solo GPS contra el destino).
--  * Regla A: la llegada es el primer `check_in` validado en el destino (no hay evento nuevo).
--  * Sin rastreo del viaje: solo se guarda la ubicación al registrar, como siempre.
--  * Sin comisión vigente, fn_register_attendance se comporta exactamente igual que antes.
-- Todo se escribe solo vía fn_* (SECURITY DEFINER); la tabla es de solo lectura (RLS).
-- =====================================================================

create type public.commission_status as enum ('active', 'cancelled');

create table public.commissions (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies(id) on delete restrict,
  employee_id      uuid not null,
  destination_name text not null check (length(btrim(destination_name)) between 3 and 80),
  dest_lat         numeric(9,6) not null check (dest_lat between -90 and 90),
  dest_lng         numeric(9,6) not null check (dest_lng between -180 and 180),
  radius_m         integer not null check (radius_m between 10 and 5000),
  timezone         text not null,
  starts_on        date not null,
  ends_on          date not null,
  status           public.commission_status not null default 'active',
  notes            text check (notes is null or length(notes) <= 500),
  created_by       uuid references auth.users(id),
  created_at       timestamptz not null default now(),
  cancelled_by     uuid references auth.users(id),
  cancelled_at     timestamptz,
  cancel_reason    text,
  foreign key (employee_id, company_id) references public.employees(id, company_id),
  unique (id, company_id),
  check (ends_on >= starts_on and ends_on - starts_on <= 120),
  check (status <> 'cancelled' or (cancelled_at is not null and length(btrim(coalesce(cancel_reason, ''))) >= 10)),
  -- Un colaborador no puede tener dos comisiones activas que se traslapen.
  constraint commissions_no_overlap exclude using gist
    (employee_id with =, daterange(starts_on, ends_on, '[]') with &&)
    where (status = 'active')
);
create index commissions_employee_dates on public.commissions (employee_id, starts_on, ends_on);
create index commissions_company_dates  on public.commissions (company_id, starts_on desc);

-- Marca de los registros hechos en comisión (para reportes y auditoría).
alter table public.attendance_events add column commission_id uuid;
alter table public.attendance_events
  add constraint attendance_events_commission_fk
  foreign key (commission_id, company_id) references public.commissions(id, company_id);
create index attendance_events_commission on public.attendance_events (commission_id) where commission_id is not null;

create trigger trg_audit_commissions after insert or update or delete on public.commissions
  for each row execute function public.tg_audit();

alter table public.commissions enable row level security;
create policy commissions_select on public.commissions for select to authenticated
  using (employee_id = public.app_my_employee_id()
         or public.app_can_supervise_employee(company_id, employee_id));

revoke all on public.commissions from anon, authenticated;
grant select on public.commissions to authenticated;
grant select, insert, update, delete on public.commissions to service_role;

-- ---------------------------------------------------------------------
-- Comisión vigente de un colaborador en un instante (fechas en la zona horaria de la comisión).
-- Uso interno: no se expone a la API.
-- ---------------------------------------------------------------------
create or replace function public.app_active_commission(p_employee uuid, p_at timestamptz)
returns public.commissions
language sql stable security definer set search_path = public as $$
  select c.*
    from public.commissions c
   where c.employee_id = p_employee
     and c.status = 'active'
     and (p_at at time zone c.timezone)::date between c.starts_on and c.ends_on
   order by c.starts_on desc
   limit 1;
$$;
revoke all on function public.app_active_commission(uuid, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Crear una comisión (admin, o supervisor con alcance sobre el colaborador).
-- ---------------------------------------------------------------------
create or replace function public.fn_create_commission(
  p_employee_id       uuid,
  p_destination_name  text,
  p_dest_lat          numeric,
  p_dest_lng          numeric,
  p_radius_m          integer,
  p_timezone          text,
  p_starts_on         date,
  p_ends_on           date,
  p_notes             text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_emp   public.employees%rowtype;
  v_today date;
  v_id    uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;

  select * into v_emp from public.employees e where e.id = p_employee_id;
  if v_emp.id is null or not public.app_can_supervise_employee(v_emp.company_id, v_emp.id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_emp.status <> 'active' then
    raise exception 'employee_inactive' using errcode = '22023',
      hint = 'El colaborador no está activo.';
  end if;

  if p_destination_name is null or length(btrim(p_destination_name)) not between 3 and 80 then
    raise exception 'invalid_destination' using errcode = '22023',
      hint = 'El nombre del destino debe tener entre 3 y 80 caracteres.';
  end if;
  if p_dest_lat is null or p_dest_lng is null
     or p_dest_lat not between -90 and 90 or p_dest_lng not between -180 and 180 then
    raise exception 'invalid_coordinates' using errcode = '22023',
      hint = 'Revisa la ubicación del destino.';
  end if;
  if p_radius_m is null or p_radius_m not between 10 and 5000 then
    raise exception 'invalid_radius' using errcode = '22023',
      hint = 'El radio debe estar entre 10 y 5000 metros.';
  end if;
  if p_timezone is null or not exists (select 1 from pg_timezone_names z where z.name = p_timezone) then
    raise exception 'invalid_timezone' using errcode = '22023',
      hint = 'Zona horaria no válida.';
  end if;

  v_today := (now() at time zone p_timezone)::date;
  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on
     or p_ends_on - p_starts_on > 120 or p_ends_on < v_today then
    raise exception 'invalid_dates' using errcode = '22023',
      hint = 'Revisa las fechas (máximo 121 días y sin comisiones ya terminadas).';
  end if;

  insert into public.commissions
    (company_id, employee_id, destination_name, dest_lat, dest_lng, radius_m, timezone,
     starts_on, ends_on, notes, created_by)
  values
    (v_emp.company_id, v_emp.id, btrim(p_destination_name), round(p_dest_lat, 6), round(p_dest_lng, 6),
     p_radius_m, p_timezone, p_starts_on, p_ends_on, nullif(btrim(coalesce(p_notes, '')), ''), auth.uid())
  returning id into v_id;

  return v_id;
exception when exclusion_violation then
  raise exception 'commission_overlap' using errcode = '23P01',
    hint = 'El colaborador ya tiene una comisión activa que se traslapa con esas fechas.';
end $$;

-- ---------------------------------------------------------------------
-- Cancelar una comisión (motivo ≥ 10 caracteres). No borra nada: los registros hechos
-- durante la comisión se conservan con su commission_id.
-- ---------------------------------------------------------------------
create or replace function public.fn_cancel_commission(p_id uuid, p_reason text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_c public.commissions%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_reason is null or length(btrim(p_reason)) < 10 then
    raise exception 'reason_required' using errcode = '22023',
      hint = 'El motivo debe tener al menos 10 caracteres.';
  end if;

  select * into v_c from public.commissions where id = p_id for update;
  if v_c.id is null or not public.app_can_supervise_employee(v_c.company_id, v_c.employee_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_c.status = 'cancelled' then
    raise exception 'already_cancelled' using errcode = '22023';
  end if;

  update public.commissions
     set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), cancel_reason = btrim(p_reason)
   where id = v_c.id;
  return v_c.id;
end $$;

revoke all on function
  public.fn_create_commission(uuid, text, numeric, numeric, integer, text, date, date, text),
  public.fn_cancel_commission(uuid, text)
  from public, anon;
grant execute on function
  public.fn_create_commission(uuid, text, numeric, numeric, integer, text, date, date, text),
  public.fn_cancel_commission(uuid, text)
  to authenticated;

-- ---------------------------------------------------------------------
-- fn_register_attendance: mismo cuerpo que en la migración base, con los cambios de comisión
-- marcados con "-- [comisión]". Sin comisión vigente el comportamiento es idéntico.
-- ---------------------------------------------------------------------
create or replace function public.fn_register_attendance(
  p_event_type       public.attendance_event_type,
  p_idempotency_key  uuid,
  p_latitude         numeric default null,
  p_longitude        numeric default null,
  p_accuracy_m       numeric default null,
  p_qr_token         text default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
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

  -- [comisión] Comisión vigente: se valida contra el destino, solo GPS y zona horaria de la comisión.
  select * into v_comm from public.app_active_commission(v_emp.id, now());
  if v_comm.id is not null then
    v_method := 'gps';
    v_tz     := v_comm.timezone;
  else
    v_method := coalesce(v_branch.registration_method, v_company.registration_method);
    v_tz     := v_tz_home;
  end if;

  -- ---- Validación GPS ----
  if v_code is null and v_method in ('gps', 'gps_qr') then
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
  if v_code is null and v_method in ('qr', 'gps_qr') then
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
  insert into public.attendance_events
    (company_id, branch_id, employee_id, event_type, timezone, method,
     latitude, longitude, accuracy_m, distance_m, qr_token_id, idempotency_key, created_by, commission_id)
  values
    (v_emp.company_id, v_emp.branch_id, v_emp.id, p_event_type, v_tz, v_method::text::public.attendance_method,
     case when v_method in ('gps','gps_qr') then round(p_latitude, 6) end,
     case when v_method in ('gps','gps_qr') then round(p_longitude, 6) end,
     case when v_method in ('gps','gps_qr') then p_accuracy_m end,
     round(v_distance, 2),
     v_qr.id, p_idempotency_key, v_uid, v_comm.id)
  returning * into v_event;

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
    'method', v_method,
    'commission_id', v_comm.id,
    'message', format('Asistencia registrada a las %s.', to_char(v_event.server_timestamp at time zone v_tz, 'HH24:MI:SS'))
  );
end $$;

-- ---------------------------------------------------------------------
-- fn_my_attendance_state: con comisión vigente devuelve el destino y ajusta método y zona horaria.
-- ---------------------------------------------------------------------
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
    'state', v_state,
    'allowed_actions', to_jsonb(v_allowed),
    'last_event', case when v_last.id is null then null else jsonb_build_object(
        'event_type', v_last.event_type,
        'server_timestamp', v_last.server_timestamp) end,
    'commission', v_commission,
    'server_now', now()
  );
end $$;
