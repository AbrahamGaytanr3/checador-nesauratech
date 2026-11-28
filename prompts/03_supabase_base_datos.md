# Etapa 3 — Configurar Supabase y la base de datos

Lee `docs/BASE_DE_DATOS.md` y la migración `supabase/migrations/20261127000001_init_schema.sql`. **No reescribas la migración**: ya está probada. Si encuentras un problema, propón una migración nueva y explícame el motivo antes de crearla.

## Antes de empezar, pregúntame
- ¿Usaremos Supabase en la nube (proyecto de desarrollo) o Supabase CLI local con Docker? Espera mi respuesta.
- Pídeme que copie `.env.example` a `.env.local` y llene las claves. **No me pidas pegar claves en el chat.**

## Tareas
1. Instala Supabase CLI como dependencia de desarrollo (`supabase`) y ejecuta `npx supabase init` si no existe `supabase/config.toml` (no borres `migrations/` ni `tests/`).
2. Aplica la migración:
   - Nube: `npx supabase link --project-ref <ref>` y `npx supabase db push` (**pide mi aprobación antes del push**).
   - Local: `npx supabase start` y `npx supabase db reset`.
3. Ejecuta las pruebas SQL contra esa base (`bash scripts/test-db.sh --supabase` en local o, en nube, contra una base PostgreSQL local con `npm run test:db`). Deben pasar las 16.
4. Genera tipos: `npx supabase gen types typescript ... > src/lib/supabase/database.types.ts` y agrega el script `db:types`.
5. Crea los clientes tipados:
   - `src/lib/supabase/client.ts` (navegador, anon key).
   - `src/lib/supabase/server.ts` (Server Components/Route Handlers con cookies, `@supabase/ssr`).
   - `src/lib/supabase/admin.ts` (`import 'server-only'`, service role, sin persistir sesión).
   - `src/proxy.ts` que refresque la sesión (en Next.js 16 `middleware.ts` se llama `proxy.ts`; lee `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`).
6. En `src/lib/attendance/`: tipos TypeScript y esquemas Zod para la respuesta de `fn_register_attendance` y `fn_my_attendance_state`, y un mapa `code → { title, tone }` para la UI. Pruebas unitarias del parseo (casos ok, rechazo y respuesta malformada).
7. En Supabase Auth: confirma que el email/contraseña está habilitado, configura plantillas de correo en español (invitación, recuperación) y la URL del sitio `NEXT_PUBLIC_APP_URL`. Documenta en el reporte qué hiciste y qué debo hacer yo en el panel.

## Criterios de aceptación
- Las 16 pruebas SQL pasan contra la base elegida (pega la salida).
- `database.types.ts` generado y usado por los tres clientes; typecheck sin errores.
- Prueba automatizada que confirme que `admin.ts` no puede importarse desde un componente cliente (o regla ESLint `no-restricted-imports`).
- Ninguna clave aparece en el código ni en el historial de git (`git log -p | grep -i service_role` vacío salvo nombres de variables).

## Entrega
Reporte de etapa + lista de pasos manuales que hice/debo hacer en el panel de Supabase.
