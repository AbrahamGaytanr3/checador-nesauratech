## Reporte etapa 10 — Despliegue y lanzamiento piloto

Fecha: 12 de diciembre de 2026. Prompt: `prompts/10_despliegue_lanzamiento.md`.

> **Resumen honesto:** producción está desplegada y verificada, pero la etapa **no cumple todos sus criterios de aceptación**. Falta la restauración de respaldo probada (depende de Supabase Pro), el texto legal definitivo y las pruebas en iPhone. Los pendientes que requieren tu aprobación están al final.

### Hecho y verificado
- **URL de producción**: `https://checador.nesauratech.com` (Vercel, dominio propio con HTTPS). `GET /api/health` respondió `{"status":"ok","checks":{"app":"ok","database":"ok"}}` el 12-dic-2026 (WebFetch).
- **Commit desplegado**: `e944aa9` (enlaces de correo con `token_hash`), deployment READY en Vercel; después solo hubo commits de documentación.
- **Ambientes** (tarea 1): desarrollo `checador-dev` y producción `checador-prod` (`zcaqaoebbxlnmffhvtcp`, us-east-1). **No hay staging**; documentado en `docs/DESPLIEGUE.md`.
- **CI** (tarea 2): `.github/workflows/ci.yml` con lint, typecheck, test, build, `security:secrets` y `test:db` en PostgreSQL 15. Corridas verdes en `a6fcd84` y `e944aa9`. **No hay E2E contra staging** (no existe staging).
- **Migraciones** (tarea 3): 12 aplicadas en `checador-prod`, verificado con `list_migrations`. Pruebas SQL en CI (`test:db`), no contra staging.
- **Supabase producción** (tarea 5): RLS en 16 de 16 tablas, 24 políticas y `anon` sin SELECT (consulta a `pg_tables`, `pg_policies` y `role_table_grants`, 12-dic-2026). SMTP propio con Resend (`no-reply@nesauratech.com`). Plantilla «Reset your password» en español, pegada y probada por el dueño el 12-dic-2026. «Confirm sign up»: sin probar; confirmar que se pegó y probarla con un registro nuevo.
- **Monitoreo** (tarea 7): `/api/health` y monitor externo gratuito cada 5 minutos (avisa por correo al cambiar de estado).
- **Piloto** (tarea 9): `docs/ALTA_EMPRESA_PILOTO.md` con ficha de datos, pasos del alta, 4 consultas de verificación y plan de soporte propuesto. Las consultas se ejecutaron en solo lectura contra la empresa demo y devolvieron: 2 sucursales con zona `America/Mexico_City` y método `gps_qr`, 0 colaboradores activos sin horario, 0 invitaciones pendientes y 1 administrador.
- **Checklists** (tarea 10): `docs/CHECKLIST_LANZAMIENTO.md` y `docs/CHECKLIST_PRUEBAS.md` actualizados con el estado real de cada punto. No marqué casillas que debe marcar el dueño.
- **Asesor de seguridad de `checador-prod`**: 28 funciones `SECURITY DEFINER` ejecutables por `authenticated` y protección de contraseñas filtradas desactivada. Revisé a mano `fn_link_invited_user` (la más delicada de las no públicas): exige sesión y ser administrador de la empresa del colaborador.

### Resultado de comandos
lint: ✅  typecheck: ✅  test: 273/273  test:db: no se corrió en local (no hay servidor PostgreSQL en este entorno); lo cubre el job `database` del CI, verde en `e944aa9`  e2e: no se corrió en esta sesión (sin cambios de código desde el último resultado conocido)  security:secrets: ✅ (repo, historial y `.next/static`)

### PENDIENTE / simulado
- **Respaldo y restauración probada** (tarea 6, criterio de aceptación): no hecho. `checador-prod` está en plan gratuito, sin respaldos automáticos. Decisión del dueño: Pro cuando el cliente pague.
- **Texto legal** (tarea 8): las páginas `/privacidad` y `/terminos` existen con texto **provisional**; falta el texto definitivo y la revisión legal.
- **Staging y E2E contra staging** (tareas 1–2): no existen.
- **Registro de errores** (tarea 7): Sentry no se agregó (pide tu aprobación).
- **Límites de tasa de Auth y límite de intentos global**: el de la app vive en memoria por instancia; no hay almacén compartido ni firewall.
- **`/registro` cerrado en la app y en Supabase** (`disable_signup: true` en dev y prod, verificado el 12-dic-2026). Invitación probada con el registro ya desactivado en dev y en prod (registros de Auth, 12-dic-2026).
- **Empresa piloto**: sin definir. `checador-prod` quedó vacío el 12-dic-2026 (sin usuarios ni empresas; la empresa demo se borró por orden del dueño); el piloto se da de alta desde cero por invitación.
- **Soporte**: canal, horario y tiempos por definir; no se inventó ningún contacto.
- **Pruebas en dispositivo real**: Safari/iPhone, varios dispositivos y empresas a la vez, carga HTTP, E2E con sesión real, GPS en interiores. Solo está validado Android/Chrome (5-dic-2026).
- **PWA instalable en iOS**: sin verificar.
- Tarea 9: no hay «script o semilla» que cree la empresa; el alta usa el flujo real de la app (decisión explicada en `docs/ALTA_EMPRESA_PILOTO.md`).

### Riesgos o decisiones que requieren aprobación
1. ~~¿Se acepta el alta del piloto por el flujo de la app en lugar de una semilla SQL?~~ **Aprobado por el dueño el 12-dic-2026.**
2. ¿Se acepta salir a piloto **sin restauración probada**? Si sí, no cargues datos reales de un cliente antes de pasar a Pro: un fallo del proyecto gratuito no se puede recuperar.
3. ~~Definir `/registro`~~ **Decidido el 12-dic-2026: solo NesAura crea empresas.** Código desplegado (`d3b368d`). Falta desactivar el registro en Supabase de `checador-prod` y probar una invitación.
4. Revocar `EXECUTE` a las funciones internas (`app_*`, `tg_*`, `fn_link_invited_user`) o dejarlas como están. Requiere migración nueva y prueba.
5. Sentry y un staging (ambos con costo o dependencia nueva).
6. Entregar el texto legal definitivo y planes y precios.

### Cómo probarlo manualmente
1. Abrir `https://checador.nesauratech.com/api/health` y ver `status: ok`.
2. Iniciar sesión como administrador de la empresa demo, abrir Personal y confirmar que los 3 colaboradores tienen cuenta y horario.
3. Repetir «Recuperar contraseña» abriendo el correo desde la app de Gmail (ya probado el 12-dic-2026) y hacer un registro de empresa nuevo para probar «Confirm sign up».
4. Registrar entrada, descanso y salida desde un celular dentro y fuera de la geocerca.
5. Seguir `docs/ALTA_EMPRESA_PILOTO.md` con una empresa de prueba y correr las 4 consultas de verificación.
