# Guía de despliegue y lanzamiento comercial

## 1. Arquitectura de ambientes

| Ambiente | Supabase | Hosting | Uso |
|---|---|---|---|
| Desarrollo | Proyecto `checador-dev` (o local con CLI) | `localhost:3000` | Construcción diaria |
| Pruebas (staging) | **No existe todavía** (decisión de costo; hoy `checador-dev` hace de pruebas) | Vercel Preview | Pruebas E2E con sesión real y demo: pendiente |
| Producción | Proyecto `checador-prod` (región más cercana a México disponible) | Vercel Production / dominio propio | Clientes reales |

Nunca uses datos reales de clientes en desarrollo o pruebas.

## 2. Primer despliegue (resumen)

1. Sube el repositorio a GitHub (privado).
2. Crea el proyecto Supabase de producción. Guarda la contraseña de la base en un gestor de contraseñas.
3. `npx supabase link --project-ref <ref-prod>` → `npx supabase db push`.
4. Verifica RLS:
   ```sql
   select tablename, rowsecurity from pg_tables where schemaname = 'public';
   select tablename, policyname from pg_policies where schemaname = 'public' order by 1;
   ```
   Todas las tablas deben tener `rowsecurity = true`.
5. Supabase → Authentication: URL del sitio = dominio de producción; URLs de redirección permitidas; plantillas en español; SMTP propio (p. ej. `no-reply@nesauratech.com`).
6. Vercel → importar repositorio → variables de entorno de producción (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`, etc.).
7. Dominio: agregar `checador.nesauratech.com` (o el que elijas) en Vercel y configurar el registro DNS que indique.
8. Probar: registro de empresa, invitación, registro GPS, QR, reporte, en celulares reales.

## 3. Flujo de cambios después del lanzamiento

`rama → PR (CI: lint, typecheck, test, build, test:db) → merge a main → staging → pruebas → promoción a producción`.
Migraciones: siempre nuevas, nunca editar las aplicadas; aplicar primero en staging.

## 4. Respaldo y recuperación

- Activar backups diarios del plan de Supabase (Pro: 7 días; el plan gratuito no los tiene). PITR es un complemento de pago aparte y reemplaza a los diarios; considerarlo con clientes de pago. Los archivos de Storage (PDFs) no van en el respaldo de la base.
- Monitoreo: `GET /api/health` (200 = app y base responden; 503 = falla de base o de llave de servicio). Se conecta a un monitor externo con revisión cada 5 minutos.
- Ensayo trimestral: restaurar el respaldo más reciente en un proyecto temporal, ejecutar las pruebas SQL y verificar conteos. Anotar fecha, duración y resultado.
- Exportación mensual adicional (`pg_dump`) cifrada y guardada fuera de Supabase.

## 5. Seguridad operativa

- Acceso al panel de Supabase y Vercel con 2FA.
- Rotar la service role key si se sospecha exposición.
- Revisar `audit_logs` y `attendance_attempts` ante reportes de abuso (p. ej. muchos `outside_geofence` o `qr_other_branch`).
- Definir política de retención (propuesta a validar: coordenadas 12 meses, intentos rechazados 90 días).

## 6. Lanzamiento comercial

1. **Piloto (2–4 semanas)** con 1 empresa, 1–2 sucursales, 10–30 colaboradores. Medir: % de registros exitosos al primer intento, motivos de rechazo, tiempo de registro, tickets de soporte.
2. **Ajustes** de tolerancias GPS y vigencia QR según datos del piloto.
3. **Planes y precios** (RF-16, pendiente de validar): definir límites por número de colaboradores y sucursales; la tabla `subscriptions` ya tiene `plan_code` y `max_employees`. Cobro (p. ej. Stripe o Mercado Pago) en una iteración posterior.
4. **Material**: guía de instalación de la PWA, video corto de registro, página de ventas, aviso de privacidad conforme a la LFPDPPP (revisión de un abogado).
5. **Soporte**: canal (WhatsApp Business/correo), horario, tiempos de respuesta y procedimiento para correcciones de asistencia.

## 7. Checklist del día del lanzamiento

- [x] Producción en HTTPS (`https://checador.nesauratech.com`); PWA instalada en Android validada; iPhone pendiente
- [x] RLS verificado en todas las tablas (16/16 en `checador-prod`, 12-dic-2026)
- [ ] Backups activos y restauración probada
- [x] `/api/health` y monitor externo (9-dic-2026)
- [x] CI en GitHub Actions (lint, tipos, pruebas, build, secretos y pruebas SQL)
- [~] Monitoreo de errores (Sentry): aprobado el 12-dic-2026; código en la rama `sentry-errores`. Pendiente: cuenta de Sentry, variables en Vercel (`NEXT_PUBLIC_SENTRY_DSN`; `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` y `SENTRY_PROJECT` solo si se suben mapas de código), despliegue aprobado y prueba con un error real.
- [x] Correos llegan desde `no-reply@nesauratech.com` (probado 8 y 12-dic-2026); revisar spam con otros proveedores
- [ ] Aviso de privacidad y términos publicados
- [ ] Empresa piloto creada y administradores capacitados
- [ ] Plan de soporte comunicado
