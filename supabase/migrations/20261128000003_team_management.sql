-- =====================================================================
-- Etapa 4B: gestión de equipo (invitaciones, roles, último administrador).
-- Reglas en la BD (fuente de verdad); la app solo las invoca.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Nunca dejar una empresa sin administrador activo
-- ---------------------------------------------------------------------
create or replace function public.app_company_has_active_admin(p_company uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id and p.company_id = ur.company_id
    where ur.company_id = p_company and ur.role = 'admin' and p.status = 'active'
  );
$$;

-- Se evalúa DESPUÉS de cada fila (estado final), así una operación de varias filas
-- no puede quitar a todos los administradores.
create or replace function public.tg_keep_one_admin_roles()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin'
     and exists (select 1 from public.companies where id = old.company_id)
     and not public.app_company_has_active_admin(old.company_id) then
    raise exception 'last_admin' using errcode = 'P0001',
      detail = 'La empresa debe conservar al menos un administrador activo.';
  end if;
  return null;
end $$;

create trigger trg_keep_one_admin_roles
  after update or delete on public.user_roles
  for each row execute function public.tg_keep_one_admin_roles();

create or replace function public.tg_keep_one_admin_profiles()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.company_id is not null
     and (new.status <> 'active' or new.company_id is distinct from old.company_id)
     and exists (select 1 from public.user_roles
                 where user_id = old.id and company_id = old.company_id and role = 'admin')
     and not public.app_company_has_active_admin(old.company_id) then
    raise exception 'last_admin' using errcode = 'P0001',
      detail = 'No puedes desactivar al único administrador activo.';
  end if;
  return null;
end $$;

create trigger trg_keep_one_admin_profiles
  after update of status, company_id on public.profiles
  for each row execute function public.tg_keep_one_admin_profiles();

-- ---------------------------------------------------------------------
-- 2. Estado de cuenta de cada colaborador (lee auth.users, que la app no ve)
-- ---------------------------------------------------------------------
create or replace function public.fn_team_account_status()
returns table (employee_id uuid, account_status text)
language sql stable security definer set search_path = public as $$
  select e.id,
         case
           when e.user_id is null then 'no_account'
           when e.status = 'inactive' then 'inactive'
           when u.email_confirmed_at is null and u.last_sign_in_at is null then 'invited'
           else 'active'
         end
  from public.employees e
  left join auth.users u on u.id = e.user_id
  where public.app_can_supervise_branch(e.company_id, e.branch_id);
$$;

-- ---------------------------------------------------------------------
-- 3. Vincular una cuenta recién invitada a un colaborador (lo llama el admin con su sesión,
--    así la auditoría registra al actor correcto).
-- ---------------------------------------------------------------------
create or replace function public.fn_link_invited_user(
  p_user_id uuid,
  p_employee_id uuid,
  p_role public.app_role default 'collaborator',
  p_scope_branch_id uuid default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  e public.employees%rowtype;
  u record;
  v_profile_company uuid;
  v_max integer;
  v_used integer;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into e from public.employees where id = p_employee_id for update;
  -- Mismo mensaje si no existe o es de otra empresa: no revela IDs ajenos.
  if not found or not public.app_is_admin(e.company_id) then
    raise exception 'employee_not_found' using errcode = '42501';
  end if;
  if e.status <> 'active' then
    raise exception 'employee_inactive' using errcode = '22023';
  end if;
  if e.user_id is not null and e.user_id <> p_user_id then
    raise exception 'employee_already_linked' using errcode = '23505';
  end if;
  if p_role <> 'supervisor' and p_scope_branch_id is not null then
    raise exception 'scope_only_for_supervisor' using errcode = '22023';
  end if;

  select id, email, invited_at, email_confirmed_at, last_sign_in_at into u
  from auth.users where id = p_user_id;
  if not found or e.email is null or lower(u.email) <> lower(e.email) then
    raise exception 'email_mismatch' using errcode = '22023';
  end if;

  select company_id into v_profile_company from public.profiles where id = p_user_id;
  -- Solo cuentas que acaban de ser invitadas y no se han usado, o ya de esta empresa.
  if v_profile_company is distinct from e.company_id then
    if v_profile_company is not null
       or u.invited_at is null
       or u.email_confirmed_at is not null
       or u.last_sign_in_at is not null then
      raise exception 'account_exists' using errcode = '23505';
    end if;
  end if;

  -- Límite del plan: colaboradores activos con cuenta.
  select max_employees into v_max from public.subscriptions where company_id = e.company_id;
  select count(*) into v_used from public.employees
  where company_id = e.company_id and status = 'active' and user_id is not null and id <> e.id;
  if v_max is not null and v_used + 1 > v_max then
    raise exception 'employee_limit_reached' using errcode = 'P0001',
      detail = format('Límite del plan: %s colaboradores con cuenta.', v_max);
  end if;

  update public.profiles
     set company_id = e.company_id, full_name = coalesce(full_name, e.full_name)
   where id = p_user_id;
  update public.employees set user_id = p_user_id where id = e.id;

  delete from public.user_roles where user_id = p_user_id;
  insert into public.user_roles (user_id, company_id, role, branch_id)
  values (p_user_id, e.company_id, p_role, case when p_role = 'supervisor' then p_scope_branch_id end);
end $$;

-- ---------------------------------------------------------------------
-- 4. Cambiar rol / alcance de un colaborador con cuenta
-- ---------------------------------------------------------------------
create or replace function public.fn_set_member_role(
  p_employee_id uuid,
  p_role public.app_role,
  p_scope_branch_id uuid default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  e public.employees%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into e from public.employees where id = p_employee_id for update;
  if not found or not public.app_is_admin(e.company_id) then
    raise exception 'employee_not_found' using errcode = '42501';
  end if;
  if e.user_id is null then
    raise exception 'no_account' using errcode = '22023';
  end if;
  if p_role <> 'supervisor' and p_scope_branch_id is not null then
    raise exception 'scope_only_for_supervisor' using errcode = '22023';
  end if;

  -- Conserva una sola fila (la de admin si existe) y la actualiza: así cambiar
  -- "admin → admin" no dispara falsamente la regla del último administrador.
  delete from public.user_roles
   where user_id = e.user_id and company_id = e.company_id
     and id <> (select id from public.user_roles
                where user_id = e.user_id and company_id = e.company_id
                order by (role = 'admin') desc, created_at limit 1);
  update public.user_roles
     set role = p_role, branch_id = case when p_role = 'supervisor' then p_scope_branch_id end
   where user_id = e.user_id and company_id = e.company_id;
  if not found then
    insert into public.user_roles (user_id, company_id, role, branch_id)
    values (e.user_id, e.company_id, p_role, case when p_role = 'supervisor' then p_scope_branch_id end);
  end if;
  -- Si se quitó el último admin, trg_keep_one_admin_roles revierte todo.
end $$;

-- ---------------------------------------------------------------------
-- 5. Permisos de ejecución
-- ---------------------------------------------------------------------
revoke execute on function
  public.app_company_has_active_admin(uuid),
  public.tg_keep_one_admin_roles(),
  public.tg_keep_one_admin_profiles(),
  public.fn_team_account_status(),
  public.fn_link_invited_user(uuid, uuid, public.app_role, uuid),
  public.fn_set_member_role(uuid, public.app_role, uuid)
from public, anon;

-- Solo de uso interno (triggers y funciones SECURITY DEFINER).
revoke execute on function
  public.app_company_has_active_admin(uuid),
  public.tg_keep_one_admin_roles(),
  public.tg_keep_one_admin_profiles()
from authenticated;

grant execute on function
  public.fn_team_account_status(),
  public.fn_link_invited_user(uuid, uuid, public.app_role, uuid),
  public.fn_set_member_role(uuid, public.app_role, uuid)
to authenticated;
