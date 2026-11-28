# Etapa 8 — Despliegue y lanzamiento piloto

Requisito: etapas 1–7 aprobadas y 0 defectos críticos. Lee `docs/DESPLIEGUE.md`.

## Antes de empezar, confirma conmigo
- Proveedor de hosting (recomendado: Vercel) y si tengo dominio (p. ej. `checador.nesauratech.com`).
- Región del proyecto Supabase de **producción** (separado del de desarrollo).
- Empresa piloto, sucursal y número de usuarios.
No ejecutes ningún despliegue, `db push` a producción ni cambio de DNS sin mi aprobación explícita en el chat.

## Tareas
1. **Ambientes**: desarrollo, pruebas (staging) y producción, cada uno con su proyecto Supabase y sus variables. Documenta en `docs/DESPLIEGUE.md` cuál es cuál (sin claves).
2. **CI** con GitHub Actions: en cada PR ejecutar lint, typecheck, test, build y `test:db` (servicio PostgreSQL 15 en el workflow). E2E contra staging en `main`.
3. **Migraciones**: `supabase db push` a staging → pruebas → producción. Verifica que las 16+ pruebas SQL pasan en staging.
4. **Despliegue** en Vercel: variables por ambiente (la service role solo como variable de servidor), dominio con HTTPS, región cercana a México.
5. **Supabase producción**: confirmar RLS activo en todas las tablas (consulta a `pg_tables`/`pg_policies` y pega el resultado), deshabilitar registro abierto si se decide que solo NesAura crea empresas, plantillas de correo en español, SMTP propio (dominio de NesAura) para correos, límites de tasa de Auth.
6. **Respaldo y restauración**: activar backups (o PITR según plan), y **probar una restauración** en un proyecto de pruebas. Documentar el procedimiento y el tiempo que tomó.
7. **Monitoreo**: registro de errores (p. ej. Sentry, preguntar antes de agregar), alertas básicas de disponibilidad y una página `/api/health`.
8. **Datos legales**: páginas de Aviso de privacidad y Términos con el texto que yo entregue (no inventes texto legal definitivo).
9. **Piloto**: script/semilla para crear la empresa piloto, guía rápida en PDF o página para administradores y otra para colaboradores (instalar la PWA, permisos de ubicación y cámara, cómo registrar). Formulario o canal de soporte.
10. **Checklist de salida a piloto** (Doc 06 §7) completo en `docs/CHECKLIST_PRUEBAS.md`.

## Criterios de aceptación
- Producción accesible por HTTPS, PWA instalable en Android e iOS.
- Restauración de respaldo probada y documentada.
- Checklist de piloto 100% marcado o con pendientes aprobados por mí.

## Entrega
Reporte final con: URL(s), versión desplegada (commit), resultados de pruebas en staging, pendientes y plan de soporte de las primeras 2 semanas.
