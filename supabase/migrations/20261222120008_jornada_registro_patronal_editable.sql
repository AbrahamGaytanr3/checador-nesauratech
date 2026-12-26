-- 008: el registro patronal de la empresa lo edita el administrador (antes la columna no tenía permiso de UPDATE).
-- La política companies_update ya limita el UPDATE a administradores de esa empresa; el CHECK
-- companies_employer_registration_len valida la longitud (5–40).
grant update (employer_registration) on public.companies to authenticated;
