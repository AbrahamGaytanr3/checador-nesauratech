-- =====================================================================
-- Migración 0002: fija search_path en funciones que no lo tenían.
-- Motivo: aviso del asesor de seguridad de Supabase (lint 0011,
-- function_search_path_mutable). Ninguna de las tres es SECURITY DEFINER,
-- pero fijarlo evita que un search_path manipulado cambie qué objetos usan.
-- No cambia el comportamiento.
-- =====================================================================

alter function public.tg_set_updated_at() set search_path = public;
alter function public.tg_validate_timezone() set search_path = public;
alter function public.app_distance_m(numeric, numeric, numeric, numeric) set search_path = public;
