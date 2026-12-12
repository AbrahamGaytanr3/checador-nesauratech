# Checklist antes de publicar con clientes

Corte: 12 de diciembre de 2026. Marca `[x]` al cerrar cada punto. Origen de cada pendiente: `docs/PENDIENTES.md`, `docs/REPORTE_SEGURIDAD.md` y `prompts/10_despliegue_lanzamiento.md`.
Estado: ✅ hecho · ⏳ pendiente · 🔒 bloquea el lanzamiento · 🟡 conviene antes, no bloquea.

## 1. Legal y cumplimiento (LFPDPPP)

- [ ] 🔒 Aviso de privacidad definitivo, revisado por un abogado. Debe cubrir ubicación (GPS), comprobantes médicos (dato sensible), conservación, derechos ARCO y contacto del responsable.
- [ ] 🔒 Términos y condiciones del servicio (alcance, responsabilidades del cliente como patrón, suspensión, limitación de responsabilidad).
- [ ] 🔒 Aviso de privacidad para los colaboradores, que el cliente deba entregarles (el cliente es el responsable; NesAura es encargado). Contrato de tratamiento de datos con cada cliente.
- [ ] 🔒 Consentimiento de ubicación y cámara visible antes del primer registro.
- [ ] 🟡 Política de retención: coordenadas, `attendance_attempts`, comprobantes PDF y bajas de empresa.
- [ ] 🟡 Procedimiento para atender solicitudes ARCO y para borrar o exportar los datos de un cliente.
- [ ] 🟡 Definir qué pasa con los datos si el cliente cancela.
- [ ] 🟡 Datos fiscales de NesAura Tech y forma de facturación.

## 2. Negocio

- [ ] 🔒 Planes y precios (el límite de colaboradores por plan ya se aplica al invitar).
- [ ] 🟡 Forma de cobro y de alta de clientes (registro abierto o solo por NesAura).
- [ ] 🟡 Empresa piloto, sucursal y número de usuarios.
- [ ] 🟡 Canal de soporte y tiempos de respuesta. **Canal y horario definidos el 12-dic-2026** (Soporte_nesauratech@gmail.com, lunes a viernes de 8:00 a 18:00, excepto festivos; ya en las guías). Falta: tiempos de respuesta y mostrarlo en la app.
- [~] 🟡 Guía rápida para administradores y otra para colaboradores: **borrador** en `docs/GUIA_ADMINISTRADOR.md` y `docs/GUIA_COLABORADOR.md`. Falta agregar capturas, validar el paso de iPhone y definir el contacto de soporte.
- [x] 🟡 Procedimiento de alta de la empresa piloto, ficha de datos, consultas de verificación (probadas en solo lectura contra la empresa demo el 12-dic-2026) y plan de soporte de 2 semanas como propuesta: `docs/ALTA_EMPRESA_PILOTO.md`. El canal y los tiempos de soporte siguen **por definir** por el dueño.
- [ ] 🟡 Marca final (logotipo) si se contrata diseño.

## 3. Infraestructura

- [x] 🔒 Proyecto Supabase de producción separado (`checador-prod`, 9-dic-2026 UTC): 12 migraciones aplicadas (verificado con `list_migrations` el 12-dic-2026), cron y bucket `absence-documents` creados, variables de producción en Vercel apuntando a prod (despliegue READY). `checador-dev` queda para desarrollo.
- [x] 🔒 SMTP con dominio propio: Resend con `no-reply@nesauratech.com` (dominio verificado, DKIM/SPF; DMARC en `p=none`). Probado el 8-dic-2026: el correo llega desde `no-reply@nesauratech.com`. Pendiente menor: endurecer DMARC y rotar la API key antes del lanzamiento.
- [x] 🔒 Dominio propio con HTTPS: `https://checador.nesauratech.com` (Vercel; DNS en Cloudflare, CNAME sin proxy). Site URL y Redirect URLs de Supabase y `NEXT_PUBLIC_APP_URL` actualizados el 8-dic-2026.
- [ ] 🔒 Planes de pago de Vercel y Supabase (el plan gratuito pausa proyectos inactivos y no incluye respaldos diarios). **Decisión del dueño (12-dic-2026): pasar `checador-prod` a Supabase Pro cuando el cliente pague.** Hasta entonces no hay respaldos: no cargar datos reales de un cliente antes de ese cambio.
- [ ] 🔒 Respaldos activos y **una restauración probada** en un proyecto de pruebas, con el tiempo que tardó.
- [~] 🟡 Monitoreo: `/api/health` **hecho y desplegado el 9-dic-2026** (200 con `{"status":"ok"}` si la app y la base responden; 503 si no; sin datos sensibles; prueba `tests/unit/health.test.ts`). Monitor externo gratuito creado por el dueño apuntando a `https://checador.nesauratech.com/api/health` (revisa cada 5 min; avisa por correo solo cuando cambia el estado). **Sentry: aprobado el 12-dic-2026, programado y probado en la rama `sentry-errores` (PR #1 en borrador), pero EN PAUSA por decisión del dueño hasta tener mínimo 2 empresas reales.** No se despliega antes. Al reactivarlo falta: cuenta y proyecto en Sentry, `NEXT_PUBLIC_SENTRY_DSN` en Vercel Production, aprobación de despliegue y prueba con un error real.
- [x] 🟡 CI con GitHub Actions (11-dic-2026, `.github/workflows/ci.yml`): en cada PR y push a `main` corre lint, typecheck, test, build, escaneo de secretos y `test:db` en PostgreSQL 15. Primera corrida en verde (commit `a6fcd84`). Sin E2E en CI: no hay staging.
- [ ] 🟡 Región de Vercel cercana a México (hoy Supabase está en us-east-2).
- [ ] 🟡 Redirigir `checador-nesauratech.vercel.app` a `https://checador.nesauratech.com` (Vercel → Settings → Domains). Hoy producción responde en ambas direcciones, sin redirección (verificado el 12-dic-2026).
- [~] 🟡 SMTP (Resend) configurado en `checador-prod` por el usuario. Plantilla «Reset your password» en español pegada y probada por el dueño (12-dic-2026). «Confirm sign up»: confirmar que se pegó y probarla con un registro nuevo. Plantilla de invitación: no se puede leer desde aquí; pegar la versión neutral de `supabase/templates/invite.html` (asunto «Te invitaron al Checador Digital») en `checador-prod`. En `checador-dev` sale la plantilla predeterminada en inglés.
- [x] 🔒 Enlaces de confirmar correo y recuperar contraseña que no dependan del navegador (`token_hash` + `verifyOtp`): código desplegado el 12-dic-2026, plantillas «Reset your password» y «Confirm sign up» pegadas en Supabase de `checador-prod` y **probado por el dueño el 12-dic-2026** (recuperar contraseña abriendo el correo y cambiándola con éxito). Invitaciones: sin problema. Pendiente menor: repetir la prueba de «Confirm sign up» con un registro nuevo.

## 4. Seguridad

- [ ] 🔒 Activar protección de contraseñas filtradas en Supabase Auth (el asesor de `checador-prod` la sigue marcando como desactivada el 12-dic-2026; se activa en el panel y suele requerir plan Pro, lo que no hemos confirmado).
- [ ] 🔒 Límite de intentos global (hoy en memoria por instancia): firewall de Vercel o almacén compartido.
- [x] 🔒 `/registro`: **decidido el 12-dic-2026, el alta es solo por invitación de NesAura**. Código desplegado en producción (commit `d3b368d`): `/registro` informativo, sin formulario. Probado en una vista previa contra `checador-dev`: invitación desde el panel de Supabase → crear contraseña → «Registra tu empresa». **Verificado el 12-dic-2026 (lectura de `/auth/v1/settings`)**: `disable_signup` es `true` en `checador-dev` y en `checador-prod`; CI en verde para `d3b368d` y `3c2e773`. **Invitación probada con el registro cerrado (12-dic-2026)**: en `checador-dev` la invitación desde el panel de Supabase respondió 200, el usuario aceptó y entró (registros de Auth 09:45 UTC, con `disable_signup: true` confirmado antes y después); en `checador-prod` se envió y aceptó otra invitación (09:35 UTC) y `disable_signup` es `true`. **Dato**: ese usuario de prueba quedó en `checador-prod` (confirmado, sin empresa); borrarlo en Authentication → Users antes de clientes reales.
- [~] 🔒 RLS activo en todas las tablas: **confirmado en `checador-dev` el 8-dic-2026** (16 de 16 tablas con RLS y al menos 1 política; `anon` sin SELECT en ninguna). Repetido en `checador-prod` y **reverificado el 12-dic-2026**: 16 de 16 tablas con RLS, 24 políticas y `anon` sin SELECT en ninguna tabla.
- [ ] 🟡 Prueba de seguridad externa o revisión por una segunda persona antes del primer cliente real.
- [ ] 🟡 CSP con nonces (hoy `'unsafe-inline'`).
- [ ] 🟡 Revisar avisos del asesor de Supabase: RLS initplan, políticas múltiples, FKs sin índice. Asesor de seguridad de `checador-prod` (12-dic-2026): 28 funciones `SECURITY DEFINER` ejecutables por `authenticated` (las `fn_*` son la API; se revisó `fn_link_invited_user`: exige sesión y ser admin de la empresa) y la protección de contraseñas filtradas desactivada. **Pendiente decidir** si se revoca `EXECUTE` a las funciones internas (`app_*`, `tg_*`); requiere migración y prueba.
- [ ] 🟡 Rotar claves antes del lanzamiento y guardarlas en un gestor de contraseñas; la contraseña de aplicación de Gmail incluida.
- [ ] ✅ Matriz de acceso sin accesos cruzados, secretos fuera del repo, encabezados de seguridad y `npm audit` sin altas (`docs/REPORTE_SEGURIDAD.md`).
- [ ] 🟡 Revisión de nombres de sucursales visibles para toda la empresa (confirmar que es aceptable).

## 5. Funcionalidad que falta o es de ejemplo

- [x] ✅ `/perfil` del colaborador con datos reales (8-dic-2026). Falta verla con sesión real en el celular.
- [x] 🟡 Entradas fuera de horario en `fn_attendance_report` y en el Excel: ya no cuentan como retardo y llevan la columna «Fuera de horario» (migración `20261209010810`, prueba 46).
- [x] ✅ Admin y supervisor pueden **registrar su propia asistencia** (9-dic-2026): botón «Registrarme como colaborador» en Personal (`fn_register_self_as_employee`, prueba 47); la navegación muestra «Mi checador» y «Mis ausencias». Validado por el dueño.
- [ ] 🟡 Propuesta Etapa 11 (comisiones, viaje y personal en campo): documentada en `docs/PENDIENTES.md` sección 14, sin código. Pedida por el cliente piloto; decidir antes de vender a empresas con personal foráneo.
- [ ] 🟡 Pantalla para que la gestión adjunte un PDF a una ausencia ya creada.
- [ ] 🟡 Un festivo propio agregado después no descarta las faltas ya generadas de ese día.
- [ ] 🟡 Mensaje de rechazo con distancia («estás a X m»), si se decide mostrarla.
- [ ] 🟡 Limpieza de PDFs huérfanos (subidos cuando la solicitud se rechaza).

## 6. Validación de que todo funciona

Ya validado por el dueño el 5-dic-2026 en Android/Chrome: entrada, descanso y salida, invitación por Gmail, lectura de QR, Excel, ausencia con PDF, vacaciones con aprobación, sesión al reabrir la PWA.

- [ ] 🔒 Safari en iPhone: instalar la PWA, registrar, leer QR, permisos de ubicación y cámara.
- [ ] 🔒 Prueba con **dos o más dispositivos distintos a la vez** (Android, iPhone, laptop) y al menos 2 empresas, comprobando que no se ven datos entre sí.
- [ ] 🔒 Flujo de alta completo de un cliente nuevo: registro, correo, confirmación, sucursal, geocerca, horarios, invitaciones, primer registro.
- [ ] 🔒 Recuperar contraseña y cambiar de dispositivo con correo real.
- [ ] 🟡 Prueba de carga HTTP real (k6 o desde celulares): 50 usuarios registrando; tiempo de registro < 3 s.
- [ ] 🟡 Pruebas E2E con sesión real activadas (`E2E_*`) y verdes.
- [ ] 🟡 Abrir el Excel y comparar con datos conocidos, a mano.
- [ ] 🟡 Zonas horarias: sucursal fuera de Ciudad de México y turno nocturno con datos reales.
- [ ] 🟡 Linterna y pantalla encendida del lector QR en la tablet de recepción.
- [ ] 🟡 GPS con poca precisión, en interiores y fuera de la geocerca.
- [ ] 🟡 Sin conexión: el mensaje de error aparece y no se guarda nada en silencio.
- [x] 🟡 Datos de prueba borrados en producción. **Hecho el 12-dic-2026 por orden del dueño**: se borraron la empresa demo «NesAuraTech» (2 sucursales, 3 colaboradores, 12 registros de asistencia, 9 intentos, 9 incidencias, 3 ausencias, 27 QR, 29 de auditoría) y los 3 usuarios, en una sola operación con verificación (todas las tablas en 0, RLS y triggers intactos, 12 migraciones). Copia previa entregada al dueño en `respaldo-checador-prod-2026-12-12.json` (no está en el repositorio). **Falta (dueño):** borrar a mano el PDF de ausencia que sigue en Storage → `absence-documents`. Ya no existe empresa demo: el piloto se da de alta desde cero por invitación.

## 7. Salida a piloto

- [ ] 🔒 Todos los 🔒 de arriba cerrados o con pendiente aprobado por escrito.
- [~] 🟡 Plan de soporte de las primeras 2 semanas: propuesta en `docs/ALTA_EMPRESA_PILOTO.md` §4. Falta que el dueño defina canal, horario y tiempos.
- [x] 🟡 Reporte final de la etapa 10: `docs/reportes/despliegue-lanzamiento.md` (12-dic-2026).
