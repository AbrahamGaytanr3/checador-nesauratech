-- Un administrador o supervisor también puede registrar su propia asistencia:
-- crea su registro de colaborador y lo vincula a su cuenta (sin tocar su rol).
create or replace function public.fn_register_self_as_employee(
  p_employee_code text,
  p_branch_id     uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_company uuid;
  v_branch  uuid := p_branch_id;
  v_code    text := btrim(coalesce(p_employee_code, ''));
  v_name    text;
  v_email   text;
  v_max     integer;
  v_used    integer;
  v_id      uuid;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;

  v_company := public.app_user_company_id();
  if v_company is null
     or not public.app_has_role(v_company, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if exists (select 1 from public.employees where user_id = v_uid) then
    raise exception 'already_employee' using errcode = '23505',
      hint = 'Tu cuenta ya tiene un registro de colaborador.';
  end if;

  if length(v_code) not between 1 and 40 then
    raise exception 'invalid_code' using errcode = '22023',
      hint = 'El código de colaborador debe tener entre 1 y 40 caracteres.';
  end if;

  if v_branch is null then
    select b.id into v_branch from public.branches b
     where b.company_id = v_company and b.status = 'active'
       and public.app_can_supervise_branch(v_company, b.id)
     order by b.created_at limit 2;
    if (select count(*) from public.branches b
         where b.company_id = v_company and b.status = 'active'
           and public.app_can_supervise_branch(v_company, b.id)) <> 1 then
      raise exception 'branch_required' using errcode = '22023',
        hint = 'Elige la sucursal donde registrarás tu asistencia.';
    end if;
  elsif not exists (select 1 from public.branches b
                     where b.id = v_branch and b.company_id = v_company and b.status = 'active')
        or not public.app_can_supervise_branch(v_company, v_branch) then
    raise exception 'invalid_branch' using errcode = '42501';
  end if;

  select nullif(btrim(p.full_name), ''), u.email
    into v_name, v_email
    from auth.users u left join public.profiles p on p.id = u.id
   where u.id = v_uid;
  v_name := coalesce(v_name, split_part(coalesce(v_email, ''), '@', 1));
  if length(btrim(v_name)) < 2 then
    raise exception 'name_required' using errcode = '22023',
      hint = 'Completa tu nombre en el perfil antes de registrarte como colaborador.';
  end if;

  select max_employees into v_max from public.subscriptions where company_id = v_company;
  select count(*) into v_used from public.employees
   where company_id = v_company and status = 'active' and user_id is not null;
  if v_max is not null and v_used + 1 > v_max then
    raise exception 'employee_limit_reached' using errcode = 'P0001',
      hint = format('Límite del plan: %s colaboradores con cuenta.', v_max);
  end if;

  insert into public.employees (company_id, branch_id, user_id, employee_code, full_name, email)
  values (v_company, v_branch, v_uid, v_code, btrim(v_name), v_email)
  returning id into v_id;
  return v_id;
exception when unique_violation then
  if exists (select 1 from public.employees where user_id = v_uid) then
    raise exception 'already_employee' using errcode = '23505',
      hint = 'Tu cuenta ya tiene un registro de colaborador.';
  end if;
  raise exception 'code_taken' using errcode = '23505',
    hint = 'Ya existe un colaborador con ese código.';
end $$;

revoke all on function public.fn_register_self_as_employee(text, uuid) from public, anon;
grant execute on function public.fn_register_self_as_employee(text, uuid) to authenticated;
