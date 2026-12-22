-- 002 · Esquema: columnas, restricciones, tablas nuevas, RLS, permisos y auditoría.
-- Requiere 001 aplicada y confirmada. No contiene UPDATE sobre datos existentes
-- (evita llenar audit_logs con ruido): las filas anteriores quedan con valores por defecto.

------------------------------------------------------------------------------
-- Utilidad: validación de CURP (se usa en CHECK y en la importación masiva)
------------------------------------------------------------------------------
create or replace function public.app_is_valid_curp(p_curp text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select p_curp ~ '^[A-Z][AEIOUX][A-Z]{2}[0-9]{2}(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])[HMX](AS|BC|BS|CC|CL|CM|CS|CH|DF|DG|GT|GR|HG|JC|MC|MN|MS|NT|NL|OC|PL|QT|QR|SP|SL|SR|TC|TS|TL|VZ|YN|ZS|NE)[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9][0-9]$';
$$;

------------------------------------------------------------------------------
-- Empresa: registro patronal, umbral de horas extra y ventana offline
------------------------------------------------------------------------------
alter table public.companies
  add column employer_registration text,
  add column overtime_threshold_minutes integer not null default 15,
  add column offline_max_hours integer not null default 72,
  add constraint companies_overtime_threshold_check
    check (overtime_threshold_minutes between 0 and 120),
  add constraint companies_offline_max_hours_check
    check (offline_max_hours between 1 and 168),
  add constraint companies_employer_registration_len
    check (employer_registration is null or length(btrim(employer_registration)) between 5 and 40);

------------------------------------------------------------------------------
-- Colaborador: CURP, puesto y modalidad de trabajo
------------------------------------------------------------------------------
alter table public.employees
  add column curp text,
  add column job_title text,
  add column work_mode text not null default 'onsite',
  add column remote_days smallint[] not null default '{}',
  add constraint employees_curp_format
    check (curp is null or public.app_is_valid_curp(curp)),
  add constraint employees_job_title_len
    check (job_title is null or length(btrim(job_title)) between 2 and 120),
  add constraint employees_work_mode_check
    check (work_mode in ('onsite','hybrid','remote')),
  add constraint employees_remote_days_check
    check (remote_days <@ '{1,2,3,4,5,6,7}'::smallint[]);

-- Una misma CURP no puede estar dos veces activa en la empresa.
create unique index employees_company_curp_active_uq
  on public.employees (company_id, curp)
  where curp is not null and status = 'active';

------------------------------------------------------------------------------
-- Horario: tipo de turno (define el tope diario legal de horas ordinarias)
------------------------------------------------------------------------------
alter table public.schedules
  add column shift_type text not null default 'diurna',
  add constraint schedules_shift_type_check
    check (shift_type in ('diurna','nocturna','mixta'));

------------------------------------------------------------------------------
-- Eventos de asistencia: origen, llegada al servidor y motivo del registro alternativo
------------------------------------------------------------------------------
-- received_at queda NULL en filas anteriores ("antes de esta columna"); los reportes usan coalesce.
alter table public.attendance_events
  add column received_at timestamptz,
  add column origin text not null default 'online',
  add column alt_reason text,
  add constraint attendance_events_origin_check
    check (origin in ('online','offline_sync','alternative','manual')),
  add constraint attendance_events_alt_reason_check
    check (alt_reason is null or alt_reason in ('no_network','no_power','device_failure')),
  add constraint attendance_events_alt_consistency
    check ((origin = 'alternative') = (alt_reason is not null));

alter table public.attendance_events
  alter column received_at set default clock_timestamp();

------------------------------------------------------------------------------
-- Incidencias: nuevo tipo para registros capturados sin conexión (revisión del supervisor)
------------------------------------------------------------------------------
alter table public.incidents
  drop constraint incidents_type_check,
  add constraint incidents_type_check
    check (type = any (array['late','missing_check_in','missing_check_out','incomplete_break',
                             'manual_correction','offline_record','other']::text[]));

------------------------------------------------------------------------------
-- Comisiones: agrupar varias comisiones creadas en lote
------------------------------------------------------------------------------
alter table public.commissions add column group_id uuid;
create index commissions_group on public.commissions (group_id) where group_id is not null;

------------------------------------------------------------------------------
-- Solicitudes de corrección del trabajador (Sexta disposición, plazo de 15 días)
------------------------------------------------------------------------------
create type public.correction_request_status as enum ('pending','approved','rejected');

create table public.attendance_correction_requests (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null,
  employee_id        uuid not null,
  event_id           uuid,
  work_date          date not null,
  kind               text not null check (kind in ('clarify','void','add')),
  proposed_event_type public.attendance_event_type,
  proposed_timestamp timestamptz,
  reason             text not null check (length(btrim(reason)) between 10 and 500),
  status             public.correction_request_status not null default 'pending',
  decided_by         uuid references auth.users(id),
  decided_at         timestamptz,
  decision_note      text check (decision_note is null or length(decision_note) <= 500),
  resulting_event_id uuid,
  created_at         timestamptz not null default now(),
  foreign key (employee_id, company_id) references public.employees (id, company_id),
  foreign key (event_id, company_id)    references public.attendance_events (id, company_id),
  constraint correction_requests_add_fields
    check (kind <> 'add' or (proposed_event_type is not null and proposed_timestamp is not null)),
  constraint correction_requests_void_event
    check (kind <> 'void' or event_id is not null),
  constraint correction_requests_decision_fields
    check (status = 'pending' or (decided_by is not null and decided_at is not null))
);

create index correction_requests_company_status
  on public.attendance_correction_requests (company_id, status, created_at desc);
create index correction_requests_employee_date
  on public.attendance_correction_requests (employee_id, work_date);
-- Una sola solicitud pendiente por registro.
create unique index correction_requests_one_pending_per_event
  on public.attendance_correction_requests (event_id)
  where status = 'pending' and event_id is not null;

alter table public.attendance_correction_requests enable row level security;

create policy correction_requests_select on public.attendance_correction_requests
  for select to authenticated
  using (employee_id = public.app_my_employee_id()
         or public.app_can_supervise_employee(company_id, employee_id));

revoke all on public.attendance_correction_requests from anon, authenticated;
grant select on public.attendance_correction_requests to authenticated;

create trigger trg_audit_attendance_correction_requests
  after insert or update on public.attendance_correction_requests
  for each row execute function public.tg_audit();

------------------------------------------------------------------------------
-- Lotes de importación de colaboradores (historial de cargas masivas)
------------------------------------------------------------------------------
create table public.employee_import_batches (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id),
  created_by    uuid references auth.users(id),
  source_name   text check (source_name is null or length(source_name) <= 200),
  total_rows    integer not null,
  created_count integer not null,
  skipped_count integer not null,
  error_count   integer not null,
  detail        jsonb not null default '[]'::jsonb,
  created_at    timestamptz not null default now()
);
create index employee_import_batches_company on public.employee_import_batches (company_id, created_at desc);

alter table public.employee_import_batches enable row level security;

create policy employee_import_batches_select on public.employee_import_batches
  for select to authenticated
  using (public.app_is_admin(company_id));

revoke all on public.employee_import_batches from anon, authenticated;
grant select on public.employee_import_batches to authenticated;

------------------------------------------------------------------------------
-- Privacidad de la CURP: solo el administrador y el propio colaborador la ven.
-- Los supervisores siguen viendo el resto de columnas de employees.
-- OJO: el front no debe usar select('*') sobre employees con rol supervisor;
-- debe pedir columnas. Columnas nuevas futuras requieren GRANT SELECT (col).
------------------------------------------------------------------------------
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
     and (public.app_is_admin(e.company_id) or e.user_id = auth.uid());
$function$;

revoke all on function public.fn_employee_curp(uuid) from public, anon;
grant execute on function public.fn_employee_curp(uuid) to authenticated, service_role;

do $do$
declare v_cols text;
begin
  select string_agg(format('%I', column_name), ', ' order by ordinal_position)
    into v_cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'employees' and column_name <> 'curp';
  execute 'revoke select on public.employees from authenticated';
  execute format('grant select (%s) on public.employees to authenticated', v_cols);
end
$do$;
