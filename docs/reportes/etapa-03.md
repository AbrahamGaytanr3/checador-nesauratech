# Reporte etapa 03 — Configurar Supabase y la base de datos

Fecha: 2026-11-28 · Modalidad elegida: **Supabase en la nube** (proyecto `checador-dev`, ref `txfritsjasceoqxdnojh`, región us-east-2).

## Hecho y verificado

- **Migración base aplicada en `checador-dev`** (conector de Supabase, con aprobación del usuario).
  - Verificación de fidelidad: huella de las 17 funciones (`md5` del código de cada una), 14 tablas y 23 políticas **idéntica** a la de la migración del repositorio aplicada en PostgreSQL local (`d01871fc6e3afbdf8f0e181fd20391c3`).
  - RLS activado en todas las tablas de `public`.
  - Privilegios comprobados en la nube: `anon` no puede leer ninguna tabla ni ejecutar `fn_register_attendance`; `authenticated` no puede insertar en `attendance_events`; `authenticated` sí puede ejecutar `fn_register_attendance`.
  - Historial de migraciones alineado con el repositorio: versión `20261127000001` (`init_schema`), para que `supabase db push` no intente aplicarla de nuevo.
- **Tipos generados** desde el proyecto real: `src/lib/supabase/database.types.ts` (excluido de Prettier por ser generado). Script `npm run db:types` (usa `SUPABASE_PROJECT_REF`).
- **Clientes tipados** con `Database`:
  - `src/lib/supabase/client.ts` — navegador, clave pública.
  - `src/lib/supabase/server.ts` — `server-only`, cookies con `getAll`/`setAll` de `@supabase/ssr`.
  - `src/lib/supabase/admin.ts` — `server-only`, clave secreta, sin persistir sesión.
  - `src/lib/supabase/session.ts` + `src/proxy.ts` — refresca la sesión con `auth.getClaims()` en cada petición (excluye estáticos, íconos, manifest, `sw.js` y `/offline`). Si faltan las variables de Supabase, deja pasar la petición y avisa una vez en el log (la versión de prueba en Vercel sigue funcionando).
- **Asistencia** (`src/lib/attendance/`): esquemas Zod de `fn_register_attendance` (unión discriminada por `ok`; un `ok:true` con código de rechazo se considera respuesta inválida) y de `fn_my_attendance_state`; mapa `código → { title, tone }` y etiquetas de movimientos. Prueba: `tests/unit/attendance-schemas.test.ts` (aceptado, reintento, rechazo, 6 respuestas malformadas, estado válido/inválido, cobertura del mapa).
- **Frontera cliente/servidor**:
  - `tests/unit/server-boundary.test.ts` revisa todos los archivos `"use client"` y falla si importan `admin`, `server`, `env.server` o mencionan la clave secreta; además confirma que esos tres módulos importan `server-only`.
  - Regla ESLint `no-restricted-imports` en `src/components/**` y `client.ts`.
- **Supabase CLI** (`supabase` como dependencia de desarrollo, v3.4.0) y `supabase/config.jsonc` (formato nuevo de la CLI): `project_id`, `site_url` local, URLs de redirección (local y Vercel), contraseña mínima de 8 caracteres y plantillas de correo en español (`supabase/templates/`: invitación, recuperación y confirmación).
- **Prueba de humo** con las variables reales de `checador-dev` en `.env.local` (no se sube a Git): compilación de producción y respuesta 200 en `/`, `/login`, `/inicio`, `/panel`, `/offline` y `/manifest.webmanifest`, también con una cookie de sesión inválida.

## Resultado de comandos

```
lint: ✅  typecheck: ✅  test: 41/41  test:db: 17/17  e2e: 78/78
```

- `scripts/test-db.sh` ahora ejecuta todos los archivos `supabase/tests/0[1-9]_*.sql` y muestra cuál falló.
- `npm run test:db` corre en PostgreSQL local con el stub de Supabase (en modo nube no se ejecutan pruebas que insertan datos en `checador-dev`). La prueba 15 se salta sola antes de las 00:40 (hora de México); se repitió a las 00:41 y pasó.
- Búsqueda de secretos: `git log -p | grep -i service_role` solo muestra nombres de variables y comentarios.

## PENDIENTE / simulado

- Las pantallas siguen usando `src/lib/demo-data.ts`: el inicio de sesión, el alta de empresa y el estado del colaborador se conectan a Supabase en la **etapa 4**.
- Plantillas de correo y URL del sitio en la **nube**: la CLI solo las aplica en local. Hay que copiarlas a mano en el panel (ver pasos abajo).
- Los correos usan `{{ .ConfirmationURL }}`; en la etapa 4 se evaluará cambiar al flujo con `token_hash` y una ruta `/auth/confirm`.
- El servidor de correo integrado de Supabase tiene un límite bajo de envíos por hora; para clientes reales se necesitará SMTP propio (etapa 10).

## Riesgos o decisiones que requieren aprobación

- **Avisos del asesor de seguridad de Supabase** (revisados con el usuario):
  1. ✅ **Resuelto** con la migración `20261128000001_fix_function_search_path.sql` (aprobada y aplicada en `checador-dev`): `tg_set_updated_at`, `tg_validate_timezone` y `app_distance_m` ahora fijan `search_path`. Prueba nueva `supabase/tests/02_function_search_path_tests.sql` (caso 17): falla sin la migración y pasa con ella. El asesor ya no muestra este aviso.
  2. **Se mantiene a propósito**: el aviso "funciones SECURITY DEFINER ejecutables por usuarios autenticados". Las `fn_*` son la API oficial del checador. Las `app_*` las usan las políticas RLS, que se evalúan con los permisos del usuario, así que necesitan `EXECUTE` para `authenticated`; quitarlo rompería el aislamiento. Solo responden sobre el propio usuario (¿soy admin de X?, ¿cuál es mi empresa?) y no exponen datos de otros. Moverlas a un esquema no expuesto implicaría recrear casi todas las funciones; se reevaluará en la etapa 7 (seguridad).
- El proyecto se llama `checador-dev` y está en **us-east-2**. Para producción se recomienda un proyecto separado (`checador-prod`).

## Pasos manuales en el panel de Supabase (proyecto `checador-dev`)

1. **Authentication → Sign In / Providers → Email**: confirmar que está habilitado (viene activo por defecto).
2. **Authentication → URL Configuration**:
   - Site URL: `https://checador-nesauratech.vercel.app`
   - Redirect URLs: `https://checador-nesauratech.vercel.app/**` y `http://localhost:3000/**`
3. **Authentication → Emails → Templates**: pegar el asunto y el HTML de `supabase/templates/` en *Invite user*, *Reset password* y *Confirm signup*.
4. **Authentication → Policies (contraseñas)**: longitud mínima 8.

## Pasos manuales en Vercel (proyecto `checador-nesauratech`)

Settings → Environment Variables (Production y Preview), luego *Redeploy*:

| Variable | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://txfritsjasceoqxdnojh.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | la *publishable key* (`sb_publishable_...`) de Settings → API Keys |
| `NEXT_PUBLIC_APP_URL` | `https://checador-nesauratech.vercel.app` |

La clave secreta (`SUPABASE_SERVICE_ROLE_KEY`) todavía **no** hace falta; se agregará cuando se use (invitaciones).

## Cómo probarlo manualmente

1. Copia `.env.example` a `.env.local` y llena las tres variables de la tabla anterior (con `NEXT_PUBLIC_APP_URL=http://localhost:3000`).
2. `npm run dev` y abre `http://localhost:3000`: el sitio carga igual que antes (las pantallas aún usan datos de ejemplo).
3. En Supabase → Table Editor verás las 14 tablas vacías con RLS activado.
4. `npm run test` y `npm run typecheck` deben pasar.
