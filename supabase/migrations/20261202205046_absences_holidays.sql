-- =====================================================================
-- Etapa 8: ausencias (vacaciones, permisos, incapacidades, faltas) y festivos.
-- Spec: prompts/11_ausencias_festivos.md
--
--  * Festivos oficiales (LFT art. 74) calculados por regla: fn_official_holidays.
--  * Festivos propios por empresa/sucursal: branch_holidays (admin; supervisor solo su sucursal).
--  * Ausencias: solicitud del colaborador -> aprobación de la gestión, o registro directo.
--  * Comprobante PDF de incapacidad en bucket privado `absence-documents`.
--  * Ningún día cubierto genera falta; los reportes los distinguen.
-- Todo se escribe solo vía fn_* (SECURITY DEFINER); las tablas son de solo lectura (RLS).
-- =====================================================================

create type public.absence_type as enum
  ('vacation', 'unjustified_absence', 'unpaid_leave', 'paid_leave', 'medical_leave');
create type public.absence_status as enum ('pending', 'approved', 'rejected', 'cancelled');

create table public.branch_holidays (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete restrict,
  branch_id     uuid,                       -- null = todas las sucursales (solo admin)
  holiday_date  date not null,
  name          text not null check (length(btrim(name)) between 3 and 80),
  created_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  foreign key (branch_id, company_id) references public.branches(id, company_id)
);
create unique index branch_holidays_unique
  on public.branch_holidays (company_id, coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid), holiday_date);
create index branch_holidays_lookup on public.branch_holidays (company_id, holiday_date);

create table public.absences (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id) on delete restrict,
  employee_id    uuid not null,
  type           public.absence_type not null,
  start_date     date not null,
  end_date       date not null,
  reason         text check (reason is null or length(reason) <= 500),
  status         public.absence_status not null default 'pending',
  document_path  text,
  requested_by   uuid references auth.users(id),
  self_requested boolean not null default false,
  decided_by     uuid references auth.users(id),
  decided_at     timestamptz,
  decision_note  text check (decision_note is null or length(decision_note) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  foreign key (employee_id, company_id) references public.employees(id, company_id),
  unique (id, company_id),
  check (end_date >= start_date and end_date - start_date <= 120),
  check (document_path is null or type = 'medical_leave'),
  constraint absences_no_overlap exclude using gist
    (employee_id with =, daterange(start_date, end_date, '[]') with &&)
    where (status in ('pending', 'approved'))
);
create index absences_employee_dates on public.absences (employee_id, start_date, end_date);
create index absences_company_status on public.absences (company_id, status, start_date);

create trigger trg_audit_absences        after insert or update or delete on public.absences        for each row execute function public.tg_audit();
create trigger trg_audit_branch_holidays after insert or update or delete on public.branch_holidays for each row execute function public.tg_audit();

alter table public.absences enable row level security;
alter table public.branch_holidays enable row level security;
create policy absences_select on public.absences for select to authenticated
  using (employee_id = public.app_my_employee_id()
         or public.app_can_supervise_employee(company_id, employee_id));
create policy branch_holidays_select on public.branch_holidays for select to authenticated
  using (company_id = public.app_user_company_id());

revoke all on public.absences, public.branch_holidays from anon, authenticated;
grant select on public.absences, public.branch_holidays to authenticated;
grant select, insert, update, delete on public.absences, public.branch_holidays to service_role;

-- ---------------------------------------------------------------------
-- Festivos oficiales (LFT art. 74). Una fila por festivo del año.
-- ---------------------------------------------------------------------
create or replace function public.fn_official_holidays(p_year integer)
returns table (holiday_date date, name text)
language sql immutable set search_path = public as $$
  select v.d, v.n
    from (values
      (make_date(p_year, 1, 1),  'Año Nuevo', true),
      (make_date(p_year, 2, 1)  + ((8 - extract(isodow from make_date(p_year, 2, 1))::int) % 7),
                                 'Día de la Constitución (1.er lunes de febrero)', true),
      (make_date(p_year, 3, 1)  + ((8 - extract(isodow from make_date(p_year, 3, 1))::int) % 7) + 14,
                                 'Natalicio de Benito Juárez (3.er lunes de marzo)', true),
      (make_date(p_year, 5, 1),  'Día del Trabajo', true),
      (make_date(p_year, 9, 16), 'Día de la Independencia', true),
      (make_date(p_year, 10, 1), 'Transmisión del Poder Ejecutivo Federal', p_year >= 2024 and (p_year - 2024) % 6 = 0),
      (make_date(p_year, 11, 1) + ((8 - extract(isodow from make_date(p_year, 11, 1))::int) % 7) + 14,
                                 'Día de la Revolución (3.er lunes de noviembre)', true),
      (make_date(p_year, 12, 25), 'Navidad', true)
    ) as v(d, n, applies)
   where v.applies
   order by v.d;
$$;

-- Festivos que aplican a una sucursal en un rango (oficiales + propios). Si coinciden, gana el oficial.
create or replace function public.fn_holidays_in_range(p_branch_id uuid, p_from date, p_to date)
returns table (holiday_date date, name text, source text)
language sql stable set search_path = public as $$
  select distinct on (u.holiday_date) u.holiday_date, u.name, u.source
    from (
      select o.holiday_date, o.name, 'official'::text as source, 0 as pri
        from generate_series(extract(year from p_from)::int, extract(year from p_to)::int) y
        cross join lateral public.fn_official_holidays(y) o
       where o.holiday_date between p_from and p_to
      union all
      select h.holiday_date, h.name, 'custom'::text, 1
        from public.branch_holidays h
       where h.holiday_date between p_from and p_to
         and (h.branch_id is null or h.branch_id = p_branch_id)
         and h.company_id = (select b.company_id from public.branches b where b.id = p_branch_id)
    ) u
   order by u.holiday_date, u.pri;
$$;

-- Estado de un colaborador en un día: festivo o ausencia aprobada (festivo tiene prioridad).
create or replace function public.fn_employee_day_info(p_employee uuid, p_date date)
returns table (kind text, label text)
language sql stable set search_path = public as $$
  select x.kind, x.label
    from (
      select 0 as pri, 'holiday'::text as kind, h.name as label
        from public.employees e
        cross join lateral public.fn_holidays_in_range(e.branch_id, p_date, p_date) h
       where e.id = p_employee
      union all
      select 1, a.type::text, coalesce(a.reason, '')
        from public.absences a
       where a.employee_id = p_employee
         and a.status = 'approved'
         and p_date between a.start_date and a.end_date
    ) x
   order by x.pri
   limit 1;
$$;

-- ---------------------------------------------------------------------
-- Acceso a los PDF (storage.objects). Ruta: <company_id>/<employee_id>/<uuid>.pdf
-- ---------------------------------------------------------------------
create or replace function public.app_can_access_absence_doc(p_name text)
returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_parts text[] := string_to_array(coalesce(p_name, ''), '/');
  v_uuid  constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_company uuid;
  v_emp uuid;
begin
  if array_length(v_parts, 1) is distinct from 3
     or v_parts[1] !~ v_uuid or v_parts[2] !~ v_uuid
     or v_parts[3] !~ '\.pdf$' then
    return false;
  end if;
  v_company := v_parts[1]::uuid;
  v_emp := v_parts[2]::uuid;
  if v_company is distinct from public.app_user_company_id() then
    return false;
  end if;
  return v_emp = public.app_my_employee_id()
      or public.app_can_supervise_employee(v_company, v_emp);
end $$;

create or replace function public.app_absence_doc_path_ok(p_company uuid, p_employee uuid, p_path text)
returns boolean language sql immutable set search_path = public as $$
  select p_path ~ ('^' || p_company::text || '/' || p_employee::text
                   || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$');
$$;

do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'storage no disponible: bucket absence-documents no creado';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('absence-documents', 'absence-documents', false, 5242880, array['application/pdf'])
  on conflict (id) do update
    set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];

  execute $p$create policy absence_docs_select on storage.objects for select to authenticated
    using (bucket_id = 'absence-documents' and public.app_can_access_absence_doc(name))$p$;
  execute $p$create policy absence_docs_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'absence-documents' and public.app_can_access_absence_doc(name))$p$;
  -- Sin políticas de UPDATE ni DELETE: los comprobantes no se modifican ni se borran.
end $$;

-- ---------------------------------------------------------------------
-- Festivos propios
-- ---------------------------------------------------------------------
create or replace function public.fn_set_holiday(p_branch_id uuid, p_date date, p_name text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_company uuid := public.app_user_company_id();
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if v_company is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_branch_id is null then
    if not public.app_is_admin(v_company) then raise exception 'forbidden' using errcode = '42501'; end if;
  else
    if not exists (select 1 from public.branches b where b.id = p_branch_id and b.company_id = v_company)
       or not public.app_can_supervise_branch(v_company, p_branch_id) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;
  if p_name is null or length(btrim(p_name)) < 3 or length(btrim(p_name)) > 80 then
    raise exception 'invalid_name' using errcode = '22023', hint = 'El nombre debe tener entre 3 y 80 caracteres.';
  end if;
  if p_date is null or p_date < current_date - 400 or p_date > current_date + 800 then
    raise exception 'invalid_date' using errcode = '22023', hint = 'La fecha está fuera del rango permitido.';
  end if;
  if exists (select 1 from public.fn_official_holidays(extract(year from p_date)::int) o where o.holiday_date = p_date) then
    raise exception 'holiday_exists' using errcode = '23505', hint = 'Esa fecha ya es festivo oficial.';
  end if;
  insert into public.branch_holidays (company_id, branch_id, holiday_date, name, created_by)
  values (v_company, p_branch_id, p_date, btrim(p_name), auth.uid())
  returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'holiday_exists' using errcode = '23505', hint = 'Ese festivo ya está registrado.';
end $$;

create or replace function public.fn_remove_holiday(p_holiday_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_h public.branch_holidays%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_h from public.branch_holidays where id = p_holiday_id for update;
  if v_h.id is null or v_h.company_id is distinct from public.app_user_company_id() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_h.branch_id is null then
    if not public.app_is_admin(v_h.company_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  elsif not public.app_can_supervise_branch(v_h.company_id, v_h.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.branch_holidays where id = v_h.id;
end $$;

-- ---------------------------------------------------------------------
-- Ausencias
-- ---------------------------------------------------------------------
-- Descarta las faltas automáticas abiertas que quedan cubiertas por una ausencia aprobada.
create or replace function public.fn_cover_missing_check_ins(p_employee uuid, p_start date, p_end date, p_label text)
returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  update public.incidents
     set status = 'dismissed',
         resolution_note = 'Cubierta por ausencia aprobada: ' || left(p_label, 80),
         resolved_by = auth.uid(),
         resolved_at = now()
   where employee_id = p_employee
     and type = 'missing_check_in'
     and status = 'open'
     and incident_date between p_start and p_end;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function public.fn_register_absence(
  p_employee_id   uuid,
  p_type          public.absence_type,
  p_start         date,
  p_end           date,
  p_reason        text,
  p_document_path text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_emp public.employees%rowtype;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_emp from public.employees e where e.id = p_employee_id;
  if v_emp.id is null or not public.app_can_supervise_employee(v_emp.company_id, v_emp.id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 120 then
    raise exception 'invalid_dates' using errcode = '22023', hint = 'Revisa las fechas (máximo 121 días).';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 5 then
    raise exception 'reason_required' using errcode = '22023', hint = 'Escribe un motivo de al menos 5 caracteres.';
  end if;
  if p_document_path is not null
     and (p_type <> 'medical_leave' or not public.app_absence_doc_path_ok(v_emp.company_id, v_emp.id, p_document_path)) then
    raise exception 'invalid_document' using errcode = '22023';
  end if;

  insert into public.absences (company_id, employee_id, type, start_date, end_date, reason, status,
                               document_path, requested_by, self_requested, decided_by, decided_at)
  values (v_emp.company_id, v_emp.id, p_type, p_start, p_end, btrim(p_reason), 'approved',
          p_document_path, auth.uid(), false, auth.uid(), now())
  returning id into v_id;

  perform public.fn_cover_missing_check_ins(v_emp.id, p_start, p_end, p_type::text);
  return v_id;
exception when exclusion_violation then
  raise exception 'absence_overlap' using errcode = '23P01',
    hint = 'Ya existe una ausencia pendiente o aprobada que se traslapa con esas fechas.';
end $$;

create or replace function public.fn_request_absence(
  p_type          public.absence_type,
  p_start         date,
  p_end           date,
  p_reason        text,
  p_document_path text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_emp public.employees%rowtype;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_emp from public.employees e where e.id = public.app_my_employee_id();
  if v_emp.id is null then raise exception 'no_active_employee' using errcode = '42501'; end if;
  if p_type = 'unjustified_absence' then
    raise exception 'type_not_allowed' using errcode = '42501',
      hint = 'Este tipo solo lo registra la gestión.';
  end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 120 then
    raise exception 'invalid_dates' using errcode = '22023', hint = 'Revisa las fechas (máximo 121 días).';
  end if;
  if p_start < current_date - 30 then
    raise exception 'too_old' using errcode = '22023', hint = 'Solo puedes solicitar fechas de los últimos 30 días en adelante.';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 5 then
    raise exception 'reason_required' using errcode = '22023', hint = 'Escribe un motivo de al menos 5 caracteres.';
  end if;
  if p_document_path is not null
     and (p_type <> 'medical_leave' or not public.app_absence_doc_path_ok(v_emp.company_id, v_emp.id, p_document_path)) then
    raise exception 'invalid_document' using errcode = '22023';
  end if;

  insert into public.absences (company_id, employee_id, type, start_date, end_date, reason, status,
                               document_path, requested_by, self_requested)
  values (v_emp.company_id, v_emp.id, p_type, p_start, p_end, btrim(p_reason), 'pending',
          p_document_path, auth.uid(), true)
  returning id into v_id;
  return v_id;
exception when exclusion_violation then
  raise exception 'absence_overlap' using errcode = '23P01',
    hint = 'Ya existe una ausencia pendiente o aprobada que se traslapa con esas fechas.';
end $$;

create or replace function public.fn_decide_absence(p_absence_id uuid, p_approve boolean, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_a public.absences%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_a from public.absences a where a.id = p_absence_id for update;
  if v_a.id is null or not public.app_can_supervise_employee(v_a.company_id, v_a.employee_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_a.status <> 'pending' then raise exception 'not_pending' using errcode = '22023'; end if;
  if v_a.employee_id = public.app_my_employee_id() and not public.app_is_admin(v_a.company_id) then
    raise exception 'cannot_decide_own' using errcode = '42501',
      hint = 'No puedes resolver tu propia solicitud.';
  end if;
  if p_approve is null then raise exception 'invalid_decision' using errcode = '22023'; end if;
  if not p_approve and (p_note is null or length(btrim(p_note)) < 5) then
    raise exception 'note_required' using errcode = '22023', hint = 'Indica el motivo del rechazo (mínimo 5 caracteres).';
  end if;

  update public.absences
     set status = case when p_approve then 'approved' else 'rejected' end::public.absence_status,
         decided_by = auth.uid(), decided_at = now(),
         decision_note = nullif(btrim(coalesce(p_note, '')), ''),
         updated_at = now()
   where id = v_a.id;

  if p_approve then
    perform public.fn_cover_missing_check_ins(v_a.employee_id, v_a.start_date, v_a.end_date, v_a.type::text);
  end if;
end $$;

create or replace function public.fn_cancel_absence(p_absence_id uuid, p_reason text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_a public.absences%rowtype;
  v_own boolean;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_a from public.absences a where a.id = p_absence_id for update;
  if v_a.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  v_own := v_a.employee_id = public.app_my_employee_id();
  if v_a.status not in ('pending', 'approved') then raise exception 'not_cancellable' using errcode = '22023'; end if;

  if v_own and v_a.status = 'pending' then
    null;  -- el colaborador cancela su propia solicitud pendiente
  elsif public.app_can_supervise_employee(v_a.company_id, v_a.employee_id) then
    if p_reason is null or length(btrim(p_reason)) < 5 then
      raise exception 'note_required' using errcode = '22023', hint = 'Indica el motivo (mínimo 5 caracteres).';
    end if;
  else
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.absences
     set status = 'cancelled', decided_by = auth.uid(), decided_at = now(),
         decision_note = nullif(btrim(coalesce(p_reason, '')), ''), updated_at = now()
   where id = v_a.id;
end $$;

create or replace function public.fn_attach_absence_document(p_absence_id uuid, p_document_path text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_a public.absences%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_a from public.absences a where a.id = p_absence_id for update;
  if v_a.id is null
     or not (v_a.employee_id = public.app_my_employee_id()
             or public.app_can_supervise_employee(v_a.company_id, v_a.employee_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_a.type <> 'medical_leave' or v_a.status not in ('pending', 'approved') then
    raise exception 'invalid_document' using errcode = '22023';
  end if;
  if not public.app_absence_doc_path_ok(v_a.company_id, v_a.employee_id, p_document_path) then
    raise exception 'invalid_document' using errcode = '22023';
  end if;
  update public.absences set document_path = p_document_path, updated_at = now() where id = v_a.id;
end $$;

-- ---------------------------------------------------------------------
-- Reporte de ausencias y festivos: una fila por colaborador y día especial.
-- Se omiten los días de descanso del horario (salvo que haya trabajado).
-- ---------------------------------------------------------------------
create or replace function public.fn_absence_report(
  p_from        date,
  p_to          date,
  p_branch_id   uuid default null,
  p_employee_id uuid default null
) returns table (
  employee_id   uuid,
  employee_code text,
  full_name     text,
  branch_id     uuid,
  branch_name   text,
  day           date,
  kind          text,
  label         text,
  worked        boolean
)
language plpgsql stable set search_path = public as $$
#variable_conflict use_column
begin
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'Rango de fechas inválido' using errcode = '22023';
  end if;
  if p_to - p_from > 92 then
    raise exception 'El rango máximo es de 92 días' using errcode = '22023';
  end if;

  return query
  with emp as (
    select e.id as eid, e.employee_code as ecode, e.full_name as ename, e.branch_id as ebranch, b.name as bname
      from public.employees e
      join public.branches b on b.id = e.branch_id
     where (p_branch_id is null or e.branch_id = p_branch_id)
       and (p_employee_id is null or e.id = p_employee_id)
  ),
  days as (
    select g::date as d from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g
  ),
  hol as (
    select br.ebranch, h.holiday_date as hdate, h.name as hname
      from (select distinct emp.ebranch from emp) br
      cross join lateral public.fn_holidays_in_range(br.ebranch, p_from, p_to) h
  ),
  cand as (
    select emp.eid, emp.ecode, emp.ename, emp.ebranch, emp.bname, days.d, 0 as pri, 'holiday'::text as kind, hol.hname as label
      from emp
      join hol on hol.ebranch = emp.ebranch
      join days on days.d = hol.hdate
    union all
    select emp.eid, emp.ecode, emp.ename, emp.ebranch, emp.bname, days.d, 1, a.type::text, coalesce(a.reason, '')
      from emp
      join public.absences a on a.employee_id = emp.eid and a.status = 'approved'
      join days on days.d between a.start_date and a.end_date
  ),
  pick as (
    select distinct on (c.eid, c.d) c.*
      from cand c
     order by c.eid, c.d, c.pri
  )
  select p.eid, p.ecode, p.ename, p.ebranch, p.bname, p.d, p.kind, p.label, w.worked
    from pick p
    left join lateral (
      select sch.days_of_week
        from public.employee_schedules es
        join public.schedules sch on sch.id = es.schedule_id
       where es.employee_id = p.eid
         and p.d >= es.effective_from
         and (es.effective_to is null or p.d <= es.effective_to)
       order by es.effective_from desc
       limit 1
    ) s on true
    cross join lateral (
      select exists (
        select 1 from public.attendance_events x
         where x.employee_id = p.eid
           and x.status = 'accepted'
           and x.event_type = 'check_in'
           and (x.server_timestamp at time zone x.timezone)::date = p.d
      ) as worked
    ) w
   where s.days_of_week is null
      or extract(isodow from p.d)::smallint = any (s.days_of_week)
      or w.worked
   order by p.d, p.ename;
end;
$$;

revoke all on function public.fn_absence_report(date, date, uuid, uuid) from public, anon;
grant execute on function public.fn_absence_report(date, date, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Reporte de asistencia con marca de día especial y resumen con ausencias.
-- ---------------------------------------------------------------------
drop function public.fn_attendance_summary(date, date, uuid, uuid);
drop function public.fn_attendance_report(date, date, uuid, uuid);

create or replace function public.fn_attendance_report(
  p_from        date,
  p_to          date,
  p_branch_id   uuid default null,
  p_employee_id uuid default null
) returns table (
  employee_id      uuid,
  employee_code    text,
  full_name        text,
  branch_id        uuid,
  branch_name      text,
  timezone         text,
  work_date        date,
  check_in_at      timestamptz,
  break_start_at   timestamptz,
  break_end_at     timestamptz,
  check_out_at     timestamptz,
  break_minutes    integer,
  worked_minutes   integer,
  late_minutes     integer,
  is_late          boolean,
  state            text,
  method           public.attendance_method,
  corrections      integer,
  special_day      text,
  special_label    text
)
language plpgsql stable set search_path = public as $$
begin
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'Rango de fechas inválido' using errcode = '22023';
  end if;
  if p_to - p_from > 92 then
    raise exception 'El rango máximo es de 92 días' using errcode = '22023';
  end if;

  return query
  with ci as (
    select ae.id, ae.seq, ae.employee_id, ae.branch_id, ae.server_timestamp as ts,
           ae.method, ae.timezone as tz,
           lead(ae.server_timestamp) over w as next_ts,
           lead(ae.seq)              over w as next_seq
      from public.attendance_events ae
     where ae.status = 'accepted'
       and ae.event_type = 'check_in'
       and ae.server_timestamp >= (p_from::timestamp at time zone 'UTC') - interval '2 days'
       and ae.server_timestamp <  ((p_to + 1)::timestamp at time zone 'UTC') + interval '3 days'
       and (p_employee_id is null or ae.employee_id = p_employee_id)
    window w as (partition by ae.employee_id order by ae.server_timestamp, ae.seq)
  ),
  sel as (
    select ci.*, (ci.ts at time zone ci.tz)::date as wd
      from ci
     where (ci.ts at time zone ci.tz)::date between p_from and p_to
       and (p_branch_id is null or ci.branch_id = p_branch_id)
  )
  select e.id, e.employee_code, e.full_name, s.branch_id, b.name, s.tz, s.wd,
         s.ts, ev.first_break_start, ev.last_break_end, ev.check_out_at,
         coalesce(br.mins, 0)::integer,
         case when ev.check_out_at is not null
              then greatest(0, floor(extract(epoch from ev.check_out_at - s.ts) / 60)::integer
                               - coalesce(br.mins, 0)::integer)
         end,
         case when sc.expected_start is not null
              then greatest(0, floor(extract(epoch from s.ts - sc.expected_start) / 60))::integer
         end,
         coalesce(s.ts > sc.expected_start + make_interval(mins => sc.tolerance_minutes), false),
         case when ev.check_out_at is not null then 'complete' else 'incomplete' end,
         s.method,
         coalesce(ev.corrections, 0)::integer,
         ds.kind, ds.label
    from sel s
    join public.employees e on e.id = s.employee_id
    join public.branches  b on b.id = s.branch_id
    left join lateral (
      select sch.tolerance_minutes,
             ((s.wd + sch.start_time) at time zone s.tz) as expected_start
        from public.employee_schedules es
        join public.schedules sch on sch.id = es.schedule_id
       where es.employee_id = s.employee_id
         and s.wd >= es.effective_from
         and (es.effective_to is null or s.wd <= es.effective_to)
         and sch.active
         and extract(isodow from s.wd)::smallint = any (sch.days_of_week)
       order by es.effective_from desc
       limit 1
    ) sc on true
    left join lateral public.fn_employee_day_info(s.employee_id, s.wd) ds on true
    left join lateral (
      select min(x.server_timestamp) filter (where x.status = 'accepted' and x.event_type = 'break_start') as first_break_start,
             max(x.server_timestamp) filter (where x.status = 'accepted' and x.event_type = 'break_end')   as last_break_end,
             max(x.server_timestamp) filter (where x.status = 'accepted' and x.event_type = 'check_out')   as check_out_at,
             count(*) filter (where x.status = 'voided' or x.method = 'manual')                            as corrections
        from public.attendance_events x
       where x.employee_id = s.employee_id
         and (x.server_timestamp, x.seq) >= (s.ts, s.seq)
         and (s.next_ts is null or (x.server_timestamp, x.seq) < (s.next_ts, s.next_seq))
    ) ev on true
    left join lateral (
      -- Descanso = inicio aceptado hasta el siguiente fin aceptado dentro de la jornada.
      -- Un inicio sin fin no suma minutos.
      select sum(extract(epoch from be.ts - bs.server_timestamp) / 60) as mins
        from public.attendance_events bs
        cross join lateral (
          select x.server_timestamp as ts
            from public.attendance_events x
           where x.employee_id = s.employee_id
             and x.status = 'accepted'
             and x.event_type = 'break_end'
             and (x.server_timestamp, x.seq) > (bs.server_timestamp, bs.seq)
             and (s.next_ts is null or (x.server_timestamp, x.seq) < (s.next_ts, s.next_seq))
           order by x.server_timestamp, x.seq
           limit 1
        ) be
       where bs.employee_id = s.employee_id
         and bs.status = 'accepted'
         and bs.event_type = 'break_start'
         and (bs.server_timestamp, bs.seq) > (s.ts, s.seq)
         and (s.next_ts is null or (bs.server_timestamp, bs.seq) < (s.next_ts, s.next_seq))
    ) br on true
   order by s.wd, e.full_name, s.ts;
end;
$$;


create or replace function public.fn_attendance_summary(
  p_from        date,
  p_to          date,
  p_branch_id   uuid default null,
  p_employee_id uuid default null
) returns table (
  employee_id         uuid,
  employee_code       text,
  full_name           text,
  branch_name         text,
  days_worked         integer,
  late_count          integer,
  late_minutes_total  integer,
  incomplete_count    integer,
  worked_minutes      integer,
  vacation_days       integer,
  paid_leave_days     integer,
  unpaid_leave_days   integer,
  medical_leave_days  integer,
  unjustified_days    integer,
  holiday_days        integer,
  worked_special_days integer
)
language sql stable set search_path = public as $$
  with r as (select * from public.fn_attendance_report(p_from, p_to, p_branch_id, p_employee_id)),
  s as (
    select r.employee_id,
           count(distinct r.work_date)::integer as days_worked,
           count(*) filter (where r.is_late)::integer as late_count,
           coalesce(sum(r.late_minutes) filter (where r.is_late), 0)::integer as late_minutes_total,
           count(*) filter (where r.state = 'incomplete')::integer as incomplete_count,
           coalesce(sum(r.worked_minutes), 0)::integer as worked_minutes
      from r group by r.employee_id
  ),
  z as (
    select a.employee_id,
           count(*) filter (where a.kind = 'vacation')::integer as vacation_days,
           count(*) filter (where a.kind = 'paid_leave')::integer as paid_leave_days,
           count(*) filter (where a.kind = 'unpaid_leave')::integer as unpaid_leave_days,
           count(*) filter (where a.kind = 'medical_leave')::integer as medical_leave_days,
           count(*) filter (where a.kind = 'unjustified_absence')::integer as unjustified_days,
           count(*) filter (where a.kind = 'holiday')::integer as holiday_days,
           count(*) filter (where a.worked)::integer as worked_special_days
      from public.fn_absence_report(p_from, p_to, p_branch_id, p_employee_id) a
     group by a.employee_id
  )
  select e.id, e.employee_code, e.full_name, b.name,
         coalesce(s.days_worked, 0), coalesce(s.late_count, 0), coalesce(s.late_minutes_total, 0),
         coalesce(s.incomplete_count, 0), coalesce(s.worked_minutes, 0),
         coalesce(z.vacation_days, 0), coalesce(z.paid_leave_days, 0), coalesce(z.unpaid_leave_days, 0),
         coalesce(z.medical_leave_days, 0), coalesce(z.unjustified_days, 0), coalesce(z.holiday_days, 0),
         coalesce(z.worked_special_days, 0)
    from public.employees e
    join public.branches b on b.id = e.branch_id
    left join s on s.employee_id = e.id
    left join z on z.employee_id = e.id
   where (p_branch_id is null or e.branch_id = p_branch_id)
     and (p_employee_id is null or e.id = p_employee_id)
     and (e.status = 'active' or s.employee_id is not null or z.employee_id is not null)
   order by e.full_name;
$$;

revoke all on function public.fn_attendance_report(date, date, uuid, uuid) from public, anon;
revoke all on function public.fn_attendance_summary(date, date, uuid, uuid) from public, anon;
grant execute on function public.fn_attendance_report(date, date, uuid, uuid) to authenticated;
grant execute on function public.fn_attendance_summary(date, date, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Las faltas automáticas ya no se generan en días festivos ni con ausencia aprobada.
-- ---------------------------------------------------------------------
create or replace function public.fn_detect_missing_check_ins(p_days integer default 2)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  if p_days is null or p_days not between 0 and 7 then
    raise exception 'invalid_days' using errcode = '22023';
  end if;

  insert into public.incidents (company_id, employee_id, incident_date, type, detail)
  select e.company_id, r.employee_id, d.day, 'missing_check_in',
         'Sin entrada en su turno ' || to_char(r.start_time, 'HH24:MI') || '–' || to_char(r.end_time, 'HH24:MI') || '.'
    from (select g::date as day
            from generate_series(current_date - p_days, current_date, interval '1 day') g) d
    cross join lateral public.fn_daily_attendance(d.day, null) r
    join public.employees e on e.id = r.employee_id
    join public.branches b  on b.id = r.branch_id and b.status = 'active'
    join public.companies c on c.id = e.company_id and c.status = 'active'
   where r.schedule_id is not null
     and r.check_in_id is null
     and r.expected_start
         + (r.end_time - r.start_time)
         + case when r.crosses_midnight then interval '1 day' else interval '0' end
         < now()
     and not exists (select 1 from public.fn_employee_day_info(r.employee_id, d.day))
  on conflict do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Funciones de cliente: ejecutables solo con sesión. Las internas, nadie desde el cliente.
revoke all on function public.fn_official_holidays(integer), public.fn_holidays_in_range(uuid, date, date),
  public.fn_employee_day_info(uuid, date), public.fn_set_holiday(uuid, date, text), public.fn_remove_holiday(uuid),
  public.fn_register_absence(uuid, public.absence_type, date, date, text, text),
  public.fn_request_absence(public.absence_type, date, date, text, text),
  public.fn_decide_absence(uuid, boolean, text), public.fn_cancel_absence(uuid, text),
  public.fn_attach_absence_document(uuid, text), public.app_can_access_absence_doc(text),
  public.app_absence_doc_path_ok(uuid, uuid, text) from public, anon;
grant execute on function public.fn_official_holidays(integer), public.fn_holidays_in_range(uuid, date, date),
  public.fn_employee_day_info(uuid, date), public.fn_set_holiday(uuid, date, text), public.fn_remove_holiday(uuid),
  public.fn_register_absence(uuid, public.absence_type, date, date, text, text),
  public.fn_request_absence(public.absence_type, date, date, text, text),
  public.fn_decide_absence(uuid, boolean, text), public.fn_cancel_absence(uuid, text),
  public.fn_attach_absence_document(uuid, text), public.app_can_access_absence_doc(text),
  public.app_absence_doc_path_ok(uuid, uuid, text) to authenticated;
revoke all on function public.fn_cover_missing_check_ins(uuid, date, date, text) from public, anon, authenticated;
