-- =====================================================================
-- Etapa 11: editar las fechas de una comisión (extender o acortar días).
-- Decidido el 15-dic-2026: el administrador o el supervisor con alcance puede cambiar las fechas de
-- una comisión mientras no haya terminado ni esté cancelada. Las reglas viven aquí (servidor):
--   * Motivo obligatorio (≥ 10 caracteres); queda en la comisión y en la auditoría (tg_audit).
--   * Los días que ya tienen registros hechos en la comisión no se pueden quitar.
--   * No se puede mover el inicio al pasado ni dejar la comisión terminada.
--   * Sigue sin poder traslaparse con otra comisión activa del mismo colaborador.
-- Los registros ya hechos no se tocan: solo cambian las fechas en que rige la comisión.
-- =====================================================================

alter table public.commissions
  add column edited_by   uuid references auth.users(id),
  add column edited_at   timestamptz,
  add column edit_reason text;

create or replace function public.fn_update_commission_dates(
  p_id        uuid,
  p_starts_on date,
  p_ends_on   date,
  p_reason    text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_c     public.commissions%rowtype;
  v_today date;
  v_first date;
  v_last  date;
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
    raise exception 'commission_cancelled' using errcode = '22023',
      hint = 'Una comisión cancelada no se puede editar.';
  end if;

  v_today := (now() at time zone v_c.timezone)::date;
  if v_c.ends_on < v_today then
    raise exception 'commission_finished' using errcode = '22023',
      hint = 'Una comisión terminada no se puede editar.';
  end if;

  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on
     or p_ends_on - p_starts_on > 120 or p_ends_on < v_today
     or (p_starts_on <> v_c.starts_on and p_starts_on < v_today) then
    raise exception 'invalid_dates' using errcode = '22023',
      hint = 'Revisa las fechas (máximo 121 días, sin fechas pasadas ni comisiones terminadas).';
  end if;
  if p_starts_on = v_c.starts_on and p_ends_on = v_c.ends_on then
    raise exception 'no_changes' using errcode = '22023',
      hint = 'Las fechas son las mismas.';
  end if;

  -- Los días con registros hechos en esta comisión deben seguir dentro de ella.
  select min((e.server_timestamp at time zone v_c.timezone)::date),
         max((e.server_timestamp at time zone v_c.timezone)::date)
    into v_first, v_last
    from public.attendance_events e
   where e.commission_id = v_c.id;
  if v_first is not null and (p_starts_on > v_first or p_ends_on < v_last) then
    raise exception 'dates_exclude_events' using errcode = '22023',
      hint = format('Ya hay registros del %s al %s; las fechas deben incluirlos.', v_first, v_last);
  end if;

  update public.commissions
     set starts_on = p_starts_on, ends_on = p_ends_on,
         edited_by = auth.uid(), edited_at = now(), edit_reason = btrim(p_reason)
   where id = v_c.id;
  return v_c.id;
exception when exclusion_violation then
  raise exception 'commission_overlap' using errcode = '23P01',
    hint = 'El colaborador ya tiene una comisión activa que se traslapa con esas fechas.';
end $$;

revoke all on function public.fn_update_commission_dates(uuid, date, date, text) from public, anon;
grant execute on function public.fn_update_commission_dates(uuid, date, date, text) to authenticated;
