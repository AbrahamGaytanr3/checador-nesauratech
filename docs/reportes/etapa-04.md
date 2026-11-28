## Reporte etapa 04 — Autenticación, alta de empresa y permisos (4A)

### Hecho y verificado
- **Contexto de sesión** (`src/lib/auth/context.ts`, `session.ts`): usuario, empresa, roles, alcance por sucursal y colaborador vinculado. Roles y colaborador se filtran por `user_id` (un admin ve por RLS los de toda su empresa). → `tests/unit/auth-context.test.ts` (cliente simulado solo en la prueba).
- **Guards por layout** (`src/lib/auth/guards.ts`): sin sesión → `/login`; sin empresa → `/onboarding`; cuenta o empresa desactivada → cierra sesión y `/login?motivo=desactivada`; colaborador en el panel → `/inicio`; admin sin colaborador en `/inicio` → `/panel`; usuario sin rol ni colaborador → `/sin-acceso`. Solo administradores entran a la tarjeta de empresa en `/configuracion`.
- **Proxy**: redirección optimista a `/login?next=…` en rutas protegidas sin cookie o con sesión inválida. → E2E «/<ruta> sin sesión redirige a /login» (12 rutas × 3 dispositivos).
- **Pantallas con Server Actions + Zod**: `/login`, `/registro` (cuenta + empresa + sucursal + zona horaria + aceptación de aviso/términos), `/recuperar`, `/restablecer`, `/onboarding` (precarga lo escrito en el registro), `/auth/callback` (intercambio de código, solo rutas internas), `/sin-acceso`, `/privacidad`, `/terminos`. Botones deshabilitados con «Entrando…/Creando…» mientras se envía; errores por campo con `aria-invalid`. → E2E de validación de login y registro.
- **Mensajes que no revelan cuentas**: login con error genérico; recuperar y registro con correo existente responden igual que el éxito.
- **Redirecciones seguras**: `safeNextPath` rechaza `//`, `https://`, `/\`, `/auth/*`. → pruebas unitarias.
- **Límite de intentos** en memoria por IP+correo (login 10/5 min, registro 5/h, recuperar 5/15 min). → pruebas unitarias.
- **Cerrar sesión** real en el panel (menú de usuario) y en onboarding/sin-acceso.
- **Datos reales**: encabezado del panel con nombre de la empresa, rol y sucursales visibles según alcance; `/personal` lista colaboradores reales (o estado vacío); `/configuracion` guarda nombre, razón social y zona horaria (RLS `companies_update`). Se eliminaron `demoCompany` y `demoStaff`.
- **Hallazgo y corrección en Supabase**: el proyecto en la nube no daba `SELECT/INSERT/UPDATE/DELETE` a `authenticated` (los proyectos nuevos ya no lo hacen) y sí daba `TRUNCATE`. Nueva migración `20261128000002_explicit_table_grants.sql` (aplicada en checador-dev con tu aprobación) + prueba `03_table_grants_tests.sql` (caso 18). El stub local ahora imita el valor por defecto real para que esto no vuelva a pasar desapercibido.
- **Criterios de BD verificados en checador-dev** (transacción revertida, sin datos residuales): perfiles automáticos; segunda empresa → 23505; zona horaria inválida → 22023; empresa B ve 0 colaboradores, 0 sucursales de A y no puede editar A; colaborador → 42501 en `fn_issue_qr` y al intentar hacerse admin; `anon` → 42501. Matriz de permisos idéntica a la local.
- `npm run build` compila (rutas protegidas como prerender parcial; lectura de cookies solo dentro de `<Suspense>`).

### Resultado de comandos
lint: ✅  typecheck: ✅  test: 93/93  test:db: 18/18  e2e: 87/87 (12 omitidas: requieren cuentas reales, ver abajo)

### PENDIENTE / simulado
- **Flujos con sesión real sin probar de punta a punta desde aquí**: este entorno no alcanza `supabase.co` por HTTP, así que no pude ejecutar registro → correo → callback → onboarding, ni login real. Están escritas las E2E `tests/e2e/auth.spec.ts` (se activan con `E2E_ADMIN_*` y `E2E_COLLABORATOR_*`).
- **Correo de confirmación/recuperación**: con el SMTP por defecto de Supabase solo llegan correos a miembros del equipo del proyecto. Falta SMTP propio (decisión de dominio pendiente).
- **Alta e invitación de colaboradores**: etapa 4B (botón «Agregar colaborador» deshabilitado).
- **Selector de sucursal del encabezado**: muestra las sucursales reales pero aún no filtra (etapa 6).
- **Panel, inicio, historial, perfil, sucursales, horarios, incidencias, reportes, QR**: siguen con datos de ejemplo marcados (etapas 5 y 6). Reglas de registro en `/configuracion`: etapa 5.
- **Aviso de privacidad y términos**: texto provisional, PENDIENTE de revisión legal.
- **Límite de intentos**: en memoria por instancia; en producción se apoya en los límites de Supabase Auth y, si hace falta, el firewall de Vercel.

### Riesgos o decisiones que requieren aprobación
- **Push a GitHub** (despliega en Vercel): no lo hice; espera tu aprobación.
- Las advertencias de Supabase «SECURITY DEFINER ejecutable por authenticated» (11) siguen siendo intencionales; se revisan en la etapa 7.
- Si el proyecto exige confirmar correo y aún no hay SMTP propio, los clientes externos no podrán terminar el registro. Opción temporal: desactivar «Confirm email» solo en checador-dev mientras se prueba.

### Cómo probarlo manualmente
1. En Supabase → Authentication → URL Configuration: Site URL `https://checador-nesauratech.vercel.app`; Redirect URLs `https://checador-nesauratech.vercel.app/**` y `http://localhost:3000/**`.
2. En Vercel: variables `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable), `NEXT_PUBLIC_APP_URL`; luego Redeploy.
3. Abre `/registro` con el correo de tu cuenta de Supabase, crea la empresa, confirma el correo y verifica que caes en `/onboarding` con los datos precargados → «Crear empresa» → `/panel` con el nombre de tu empresa.
4. Menú de usuario → «Cerrar sesión» → abre `/panel`: debe pedir login y volver a `/panel` al entrar.
5. `/configuracion`: cambia la razón social, guarda y recarga.
6. `/recuperar` con tu correo → enlace → `/restablecer` → nueva contraseña.
