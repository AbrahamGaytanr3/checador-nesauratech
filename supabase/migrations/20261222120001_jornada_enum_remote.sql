-- 001 · Nuevo valor de enum para teletrabajo.
-- Va SOLO en su propia migración: ALTER TYPE ... ADD VALUE no se puede usar en la misma
-- transacción en la que se crea el valor.
alter type public.attendance_method add value if not exists 'remote';
