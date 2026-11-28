# Base de datos — modelo, seguridad y contrato RPC

Migración: `supabase/migrations/20261127000001_init_schema.sql` · Pruebas: `supabase/tests/01_attendance_and_rls_tests.sql`

## Tablas

| Tabla | Propósito | Escritura desde la app |
|---|---|---|
| `companies` | Empresa cliente; método de registro, tolerancias GPS, vigencia QR, zona horaria | Admin (columnas de configuración) |
| `branches` | Sucursales; zona horaria y método propios opcionales | Admin (sin borrado) |
| `profiles` | Perfil 1:1 con `auth.users`; empresa y estado | Usuario: solo `full_name`. Empresa: backend (service role) |
| `user_roles` | Roles `admin` / `supervisor` / `collaborator`, alcance opcional por sucursal | Admin |
| `employees` | Colaboradores, vínculo opcional a cuenta, baja lógica | Admin (sin borrado) |
| `schedules`, `employee_schedules` | Horarios, tolerancias, días, turnos nocturnos (`crosses_midnight`) | Admin |
| `geofences` | Círculos autorizados por sucursal (centro + radio) | Admin |
| `qr_tokens` | Hash SHA-256 de QR dinámicos, expiración y revocación | Solo `fn_issue_qr` / `fn_revoke_qr` |
| `attendance_events` | Eventos de asistencia aceptados o anulados (histórico) | Solo funciones |
| `attendance_attempts` | Intentos rechazados (sin coordenadas) | Solo funciones |
| `incidents` | Retardos, correcciones, faltantes | Funciones; supervisor/admin actualizan estado y nota |
| `audit_logs` | Quién, cuándo, antes/después | Solo triggers y funciones |
| `subscriptions` | Plan y límite de colaboradores | Backend |

## Garantías de seguridad

- **RLS** activo en todas las tablas. `anon` no tiene acceso a nada.
- **Llaves foráneas compuestas** `(x_id, company_id)`: es imposible (a nivel BD) asignar un empleado a una sucursal de otra empresa, un rol a un usuario de otra empresa, etc.
- **Columnas protegidas** por privilegios: un usuario no puede cambiar su `company_id` ni su `status`.
- **Funciones `SECURITY DEFINER`** con `search_path` fijo para todo lo crítico.
- **Permisos de tabla explícitos** (migración `20261128000002_explicit_table_grants`): los proyectos nuevos de Supabase ya no conceden `SELECT/INSERT/UPDATE/DELETE` por defecto. `authenticated` tiene `SELECT` en todo (RLS filtra filas) y escritura solo en tablas de administración; nadie de cliente tiene `TRUNCATE`. La prueba `supabase/tests/03_table_grants_tests.sql` (caso 18) valida la matriz completa; toda tabla nueva debe agregarse ahí.
- **Bloqueo por colaborador** (`SELECT … FOR UPDATE`) al registrar: dos toques simultáneos no generan dos entradas.
- **Idempotencia**: `unique (employee_id, idempotency_key)`; un reintento devuelve `code = 'replayed'` con el evento original.

## Contrato: `fn_register_attendance`

```ts
supabase.rpc('fn_register_attendance', {
  p_event_type: 'check_in' | 'break_start' | 'break_end' | 'check_out',
  p_idempotency_key: string,          // UUID v4 generado al pulsar el botón
  p_latitude?: number, p_longitude?: number, p_accuracy_m?: number,  // requeridos si método incluye GPS
  p_qr_token?: string,                // contenido del QR (64 hex) si método incluye QR
})
// => { ok: true,  code: 'accepted' | 'replayed', event_id, event_type, server_timestamp, timezone, local_time, method, message }
// => { ok: false, code: <ver CLAUDE.md>, message, method? }
```

Reglas de validación en orden: autenticación → colaborador activo → idempotencia → empresa/sucursal activas → GPS (precisión ≤ `gps_max_accuracy_m`, distancia ≤ radio + `gps_tolerance_m`) → QR (existe, misma sucursal, no revocado, vigente) → secuencia de jornada → inserción → incidencia de retardo si aplica.

Con `gps_qr` ambas validaciones deben pasar; si una falla **no** se crea evento (probado).

Máquina de estados:

| Estado | Acciones válidas |
|---|---|
| `off` (sin jornada o tras salida) | `check_in` |
| `working` | `break_start`, `check_out` |
| `on_break` | `break_end` |

## Otras funciones

- `fn_my_attendance_state()` → `{ ok, employee_name, branch_name, timezone, method, state, allowed_actions[], last_event, server_now }`
- `fn_create_company(p_name, p_branch_name?, p_timezone?, p_legal_name?)` → `uuid` de la empresa. Error `user_already_has_company` si ya tiene una.
- `fn_issue_qr(p_branch_id)` → `{ qr_id, token, expires_at }`. El token solo se devuelve una vez; se guarda su hash.
- `fn_revoke_qr(p_qr_id)`.
- `fn_correct_attendance('void', p_reason, p_event_id)` / `fn_correct_attendance('add', p_reason, p_employee_id => …, p_event_type => …, p_timestamp => …)`. Motivo ≥ 10 caracteres; genera incidencia `manual_correction` y auditoría.

### Gestión de equipo (migración `20261128000003_team_management.sql`, pruebas 19–24)

- `fn_team_account_status()` → filas `(employee_id, account_status)` con `no_account | invited | active | inactive`, limitadas al alcance del admin/supervisor.
- `fn_link_invited_user(p_user_id, p_employee_id, p_role, p_scope_branch_id?)` → solo admin. Vincula la cuenta recién invitada al colaborador y le da su rol. Errores: `employee_not_found` (42501, también para otra empresa), `employee_inactive`, `employee_already_linked`, `email_mismatch`, `scope_only_for_supervisor`, `account_exists`, `employee_limit_reached`.
- `fn_set_member_role(p_employee_id, p_role, p_scope_branch_id?)` → solo admin; reemplaza el rol (y alcance de supervisor). Error `no_account` si aún no tiene cuenta.
- Triggers `trg_keep_one_admin_*`: ninguna operación puede dejar a una empresa sin administrador activo (`last_admin`).

## Pendiente de definir antes de producción

- Política de retención de coordenadas y de `attendance_attempts`.
- Detección de jornadas abiertas demasiado tiempo (`missing_check_out`) mediante tarea programada (pg_cron o Edge Function).
- ~~Límite de colaboradores por plan aplicado en el flujo de invitación.~~ Hecho en etapa 4B (`employee_limit_reached`).
