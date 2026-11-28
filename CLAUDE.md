# CLAUDE.md — Checador de Entrada Digital (NesAura Tech)

Instrucciones permanentes para Claude Code. Léelas completas al iniciar cada sesión.
Responde y documenta **en español**. El código (nombres de variables, funciones, tablas) va en inglés.

## 1. Qué es el producto

Plataforma SaaS multiempresa de control de asistencia para PYMES de México.

- **Colaborador** (PWA en celular): inicia sesión y registra entrada, inicio/fin de descanso y salida; consulta su historial.
- **Supervisor**: consulta la asistencia de su equipo (toda la empresa o solo su sucursal) y gestiona incidencias y correcciones.
- **Administrador**: configura empresa, sucursales, colaboradores, roles, horarios, geocercas, método de registro (GPS, QR o GPS + QR) y reportes.

Documentos fuente (en `docs/fuente/` si fueron copiados; si no, pídeselos al usuario): 01 Maestro, 02 Requerimientos, 03 Arquitectura, 04 Pantallas, 05 Base de datos, 06 Plan.

## 2. Stack obligatorio

| Capa | Tecnología |
|---|---|
| App | Next.js 16 (App Router, Server Components, Route Handlers). **Antes de escribir código de Next lee `AGENTS.md` y la guía relevante en `node_modules/next/dist/docs/`**: hay cambios respecto a versiones anteriores |
| Lenguaje | TypeScript en modo `strict` |
| UI | Tailwind CSS 4 (tokens con `@theme` en `src/app/globals.css`, no hay `tailwind.config`) + componentes propios accesibles; shadcn/ui permitido |
| Datos/Auth | Supabase (PostgreSQL 15+, Auth, RLS) con `@supabase/ssr` |
| Móvil | PWA instalable (manifest + service worker) |
| Validación | Zod en todos los límites (formularios, route handlers, respuestas RPC) |
| Pruebas | Vitest (unitarias), Playwright (E2E), SQL en `supabase/tests/` |
| Control de versiones | Git, commits pequeños con mensajes en español |

No agregues dependencias fuera de esta lista sin explicar por qué y pedir confirmación.

## 3. Reglas de trabajo (no negociables)

1. **Trabaja por etapas.** Solo ejecuta la etapa del prompt actual (`prompts/NN_*.md`). No adelantes etapas ni “dejes listo” código de etapas futuras.
2. **Nada simulado se reporta como terminado.** Si algo usa datos falsos, mocks, `TODO`, botones sin acción o respuestas fijas, debe decirlo explícitamente en el reporte como **PENDIENTE**. Está prohibido decir “funciona” sin haberlo ejecutado.
3. **Verifica antes de declarar.** Al terminar cada etapa ejecuta: `npm run lint`, `npm run typecheck`, `npm run test` y, cuando aplique, `npm run test:db` y `npm run test:e2e`. Pega el resumen real de la salida.
4. **Las reglas de negocio viven en el servidor.** La base de datos (funciones `fn_*` y RLS) es la fuente de verdad. El frontend nunca decide si un registro es válido, nunca genera la hora oficial y nunca filtra datos por empresa como única protección.
5. **Migraciones inmutables.** Nunca edites una migración ya aplicada. Cualquier cambio de esquema = nueva migración en `supabase/migrations/` + prueba en `supabase/tests/`.
6. **Secretos.** `SUPABASE_SERVICE_ROLE_KEY` solo en código de servidor (`server-only`). Nunca en componentes cliente, nunca con prefijo `NEXT_PUBLIC_`, nunca en commits. `.env.local` está en `.gitignore`.
7. **Si algo del requerimiento es ambiguo o contradice este archivo, detente y pregunta.** No inventes reglas de negocio.
8. **No borres datos de asistencia.** Correcciones solo vía `fn_correct_attendance` (anular o agregar con motivo ≥ 10 caracteres y auditoría).
9. **Cambios pequeños y revisables.** Un commit por bloque lógico. No reformatees archivos ajenos a la tarea.

## 4. Modelo de datos y seguridad (ya implementado y probado)

Migración base: `supabase/migrations/20261127000001_init_schema.sql`. Pruebas: `supabase/tests/01_attendance_and_rls_tests.sql` (16 casos). Detalle en `docs/BASE_DE_DATOS.md`.

- Aislamiento multiempresa por **RLS** + **llaves foráneas compuestas** `(id, company_id)` que impiden mezclar empresas.
- Roles en `user_roles` (`admin`, `supervisor`, `collaborator`), con `branch_id` opcional para limitar supervisores a una sucursal.
- `attendance_events`, `qr_tokens`, `audit_logs`, `attendance_attempts` **no se escriben desde el cliente**; solo mediante funciones `SECURITY DEFINER`.
- Funciones RPC disponibles:
  - `fn_create_company(p_name, p_branch_name, p_timezone, p_legal_name)` → alta de empresa; quien la llama queda como admin.
  - `fn_my_attendance_state()` → estado actual del colaborador y acciones permitidas.
  - `fn_register_attendance(p_event_type, p_idempotency_key, p_latitude, p_longitude, p_accuracy_m, p_qr_token)` → registra o rechaza; devuelve `{ok, code, message, ...}`.
  - `fn_issue_qr(p_branch_id)` / `fn_revoke_qr(p_qr_id)` → QR dinámico (solo admin/supervisor con alcance).
  - `fn_correct_attendance(p_action, p_reason, ...)` → correcciones auditadas.
- Códigos de respuesta de `fn_register_attendance`: `accepted`, `replayed`, `not_authenticated`, `missing_idempotency_key`, `no_active_employee`, `company_or_branch_inactive`, `gps_required`, `gps_low_accuracy`, `no_geofence_configured`, `outside_geofence`, `qr_required`, `qr_not_found`, `qr_other_branch`, `qr_revoked`, `qr_expired`, `duplicate_event`, `invalid_sequence`. Muestra siempre el campo `message` que devuelve el servidor.

## 5. Reglas de negocio clave (Doc 02)

- RN-01 Solo usuarios autenticados registran. RN-02 No hay segunda entrada con jornada abierta. RN-03 No hay salida sin entrada. RN-04 No hay fin de descanso sin inicio.
- RN-05 Hora oficial = servidor; se guarda la zona horaria de la sucursal y se muestra la hora local de la sucursal.
- RN-07 Correcciones con permiso, motivo y auditoría. RN-08 Turnos nocturnos que cruzan medianoche. RN-09 El método se toma de la sucursal y, si no tiene, de la empresa.
- Nunca confirmes un registro en la interfaz hasta recibir respuesta `ok: true` del servidor. Sin conexión → mensaje de error, no cola silenciosa.
- Cada intento de registro lleva un `idempotency_key` (UUID) generado al pulsar el botón y reutilizado en reintentos del mismo intento.

## 6. Estructura de carpetas esperada

```
src/
  app/
    (auth)/login, (auth)/registro, (auth)/recuperar
    (colaborador)/inicio, historial, perfil
    (admin)/panel, personal, sucursales, horarios, configuracion, incidencias, reportes, qr
    api/                      # route handlers (server)
    manifest.ts
  components/ui/              # botones, inputs, tablas, badges, modales
  components/checador/        # reloj, botón de movimiento, lector QR, estado GPS
  lib/supabase/{client,server,admin}.ts   # admin.ts = service role, import 'server-only'
  lib/env.ts, lib/env.server.ts           # validación de variables (ya creados en etapa 1)
src/proxy.ts                  # en Next.js 16 reemplaza a middleware.ts (refresco de sesión)
  lib/validation/             # esquemas Zod
  lib/attendance/             # tipos y mapeo de códigos/mensajes
supabase/migrations, supabase/tests
tests/unit, tests/e2e
```

## 7. Diseño visual

Ver `docs/DISENO_VISUAL.md`. Los tokens se definen con `@theme` en `globals.css`. Resumen: azul principal `#1565C0`, azul oscuro `#0D3B66` para navegación, fondos claros, tarjetas blancas con esquinas redondeadas, botón de registro grande y circular, navegación inferior en móvil, sidebar en escritorio. Estados nunca solo por color (icono + texto). Contraste AA.

## 8. Formato del reporte al terminar cada etapa

```
## Reporte etapa NN — <nombre>
### Hecho y verificado
- ... (con el comando o prueba que lo demuestra)
### Resultado de comandos
lint: ✅/❌  typecheck: ✅/❌  test: X/Y  test:db: X/Y  e2e: X/Y
### PENDIENTE / simulado
- ... (o "Nada")
### Riesgos o decisiones que requieren aprobación
- ...
### Cómo probarlo manualmente
1. ...
```

## 9. Comandos

- `npm run dev` — servidor local
- `npm run lint` / `npm run typecheck` / `npm run test` / `npm run test:e2e` (si la descarga de navegadores de Playwright está bloqueada: `E2E_CHROME_PATH=/ruta/a/chrome npm run test:e2e`)
- `npm run test:db` — ejecuta `scripts/test-db.sh` (PostgreSQL local) o `supabase test db` si se usa Supabase CLI
- `supabase db push` — aplica migraciones al proyecto remoto (solo con aprobación del usuario)
