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

### Horarios, panel e incidencias (migraciones `20261201045430_schedules_incidents.sql` y `20261201045431_open_shifts_cron.sql`, pruebas 25–31)

- **Asignaciones sin traslape**: restricción `employee_schedules_no_overlap` (`EXCLUDE USING gist`, extensión `btree_gist`) sobre `daterange(effective_from, effective_to, '[]')` por colaborador → error `23P01`. Trigger `trg_employee_schedule_check`: `schedule_other_branch` (horario de otra sucursal) y `schedule_inactive` (23514).
- `app_can_supervise_employee(p_company, p_employee)` → la usan las políticas para limitar a supervisores de sucursal. **Cambio de RLS**: `employee_schedules_select` e `incidents_select` ya no muestran a un supervisor de sucursal los datos de otras sucursales.
- **Incidencias sin UPDATE directo**: se eliminó `incidents_update` y se revocó `update` a `authenticated`. Solo `fn_resolve_incident(p_incident_id, p_status 'resolved'|'dismissed', p_note ≥ 5)`; errores `invalid_status`, `note_required`, `forbidden` (42501), `already_closed`. `resolved_by` y `resolved_at` los pone el servidor.
- `fn_daily_attendance(p_date, p_branch_id?)` (SECURITY INVOKER, respeta RLS) → una fila por colaborador activo con horario del día, primera entrada, último movimiento, `state` (`not_started | working | on_break | finished`), minutos de retardo (tolerancia incluida) e incidencias abiertas. Turnos nocturnos: la entrada se busca desde 4 h antes del inicio hasta la salida programada del día siguiente (RN-08).
- `fn_attendance_report(p_from, p_to, p_branch_id?, p_employee_id?)` y `fn_attendance_summary(...)` (SECURITY INVOKER, respetan RLS; migración `20261202053003_attendance_reports.sql`, pruebas 34–36). **Reportes**: una fila por jornada (entrada aceptada hasta la siguiente entrada); pertenece al día local de la entrada, así que un turno nocturno cuenta en el día en que inició. Ignora eventos anulados (solo los cuenta en `corrections`, junto con los registros manuales). `worked_minutes` = salida − entrada − descansos (nulo si la jornada está incompleta); un inicio de descanso sin fin no suma. Retardo con la tolerancia del horario vigente ese día (sin horario no hay retardo). Máximo 92 días por consulta. El resumen agrega días trabajados, retardos, minutos de retardo, jornadas incompletas y horas.
- `fn_detect_open_shifts(p_hours = 16)` → solo `service_role`. Crea una incidencia `missing_check_out` por jornada abierta más de N horas, sin duplicar (índice único por `event_id`). Programada con **pg_cron** (`detect-open-shifts`, minuto 7 de cada hora). Si un proyecto no tuviera pg_cron, la alternativa es una Edge Function programada que llame a la función con la service role.
- `fn_detect_missing_check_ins(p_days = 2)` → solo `service_role` (migración `20261201062715_missing_check_ins.sql`, pruebas 32–33). **Faltas**: crea una incidencia `missing_check_in` cuando un colaborador activo tenía horario ese día y su turno terminó sin ninguna entrada aceptada (misma ventana que `fn_daily_attendance`, incluidos turnos nocturnos). Una por colaborador y día (índice único); si se descarta, no se vuelve a crear. Revisa hoy y los 2 días anteriores. Programada con pg_cron (`detect-missing-check-ins`, minuto 12 de cada hora).

## Pendiente de definir antes de producción

- Política de retención de coordenadas y de `attendance_attempts`.
- ~~Detección de jornadas abiertas demasiado tiempo (`missing_check_out`).~~ Hecho en etapa 6A (pg_cron, cada hora, umbral de 16 h confirmado el 1-dic-2026).
- ~~Límite de colaboradores por plan aplicado en el flujo de invitación.~~ Hecho en etapa 4B (`employee_limit_reached`).
