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
| `qr_tokens` | Hash SHA-256 de QR dinámicos, expiración y revocación (`display_id` = pantalla que lo emitió) | Solo `fn_issue_qr` / `fn_revoke_qr` / `fn_display_issue_qr` |
| `qr_displays` | Pantallas QR vinculadas (tabletas de recepción): hash del código de vinculación y de la credencial | Solo `fn_create_qr_display` / `fn_pair_qr_display` / `fn_revoke_qr_display` |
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
- `fn_register_self_as_employee(p_employee_code, p_branch_id?)` → `uuid` del colaborador (migración `20261209040401`, prueba 47). Para que un admin o supervisor se registre como colaborador sin perder su rol; el supervisor solo en su sucursal. Errores: `not_authenticated`, `forbidden`, `already_employee`, `invalid_code`, `branch_required`, `invalid_branch`, `name_required`, `employee_limit_reached`, `code_taken`.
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

### Ausencias, vacaciones, permisos, incapacidades y festivos (migración `20261202205046_absences_holidays.sql`, pruebas 38–44)

- **Tablas** (solo lectura para el cliente, RLS; se escriben únicamente con `fn_*`): `absences` (tipo `vacation | paid_leave | unpaid_leave | medical_leave | unjustified_absence`, estado `pending | approved | rejected | cancelled`, fechas inclusivas, máximo 121 días, motivo, `document_path` solo para incapacidad, quién solicitó/resolvió) y `branch_holidays` (festivos propios; `branch_id` nulo = toda la empresa). Restricción `absences_no_overlap` (`EXCLUDE USING gist`): un colaborador no puede tener dos ausencias pendientes/aprobadas que se traslapen (`23P01`). Ambas con auditoría (`tg_audit`).
- **Festivos oficiales** (`fn_official_holidays(año)`): se calculan por regla de la LFT art. 74: 1 ene, 1.er lunes de feb, 3.er lunes de mar, 1 may, 16 sep, 1 oct cada 6 años (2024, 2030…), 3.er lunes de nov y 25 dic. No se guardan en tabla. `fn_holidays_in_range(sucursal, desde, hasta)` une oficiales y propios (si coinciden, gana el oficial).
- **Festivos propios**: `fn_set_holiday(p_branch_id, p_date, p_name)` (admin: toda la empresa o una sucursal; supervisor: solo sus sucursales) y `fn_remove_holiday(p_holiday_id)`. Errores: `forbidden`, `invalid_name`, `invalid_date`, `holiday_exists` (fecha ya oficial o repetida).
- **Flujo**: `fn_request_absence` (colaborador; nace `pending`; no puede pedir `unjustified_absence`; fechas desde 30 días atrás), `fn_decide_absence(id, aprobar, nota)` (gestión con alcance; rechazo exige nota ≥ 5; nadie resuelve su propia solicitud salvo admin), `fn_register_absence` (gestión; queda `approved` al instante), `fn_cancel_absence` (el colaborador solo la suya pendiente; la gestión cualquiera pendiente/aprobada con motivo ≥ 5), `fn_attach_absence_document`. Al aprobar o registrar, `fn_cover_missing_check_ins` descarta (`dismissed`, con nota) las faltas automáticas abiertas de esos días.
- **Solo cuentan las ausencias aprobadas.** `fn_employee_day_info(colaborador, día)` devuelve el festivo (prioridad) o la ausencia aprobada. `fn_detect_missing_check_ins` (re-creada) ya no genera faltas en días cubiertos.
- **Comprobante de incapacidad** (dato de salud): bucket privado `absence-documents` (5 MB, solo PDF), ruta `<company_id>/<employee_id>/<uuid>.pdf`. Políticas de storage solo para `select` e `insert` (sin update ni delete): lo ven el propio colaborador y la gestión con alcance (`app_can_access_absence_doc`).
- **Reportes** (se re-crearon, columnas nuevas): `fn_attendance_report` agrega `special_day`/`special_label` (jornada trabajada en festivo o ausencia); `fn_attendance_summary` agrega días de vacación, permiso con/sin goce, incapacidad, falta injustificada, festivo y días trabajados en día especial, y ahora lista a todos los colaboradores activos (con ceros). Nueva `fn_absence_report(desde, hasta, sucursal?, colaborador?)`: una fila por colaborador y día especial; omite los días de descanso del horario salvo que haya trabajado.

### Pantallas QR vinculadas (migración `20261215100000_qr_displays.sql`, prueba 52 en `supabase/tests/17_qr_displays_tests.sql`)

- Una tableta de recepción no usa sesión de persona. Admin/supervisor con alcance genera un **código de vinculación** (`fn_create_qr_display(p_branch_id, p_name)` → `{display_id, pairing_code, code_expires_at}`; 10 caracteres sin 0/O/1/I = 50 bits, vale 15 min, de un solo uso, se devuelve una sola vez). Máximo 10 pantallas activas por sucursal; al crear se limpian los códigos vencidos o revocados que nadie canjeó.
- `fn_pair_qr_display(p_code)` (**ejecutable por `anon`**): canjea el código y devuelve la credencial (64 hex, solo su hash SHA-256 queda guardado). Vencido, usado, revocado, inexistente o sucursal inactiva responden igual: `invalid_code`.
- `fn_display_issue_qr(p_device_token)` (**ejecutable por `anon`**): emite un QR de la sucursal de la pantalla con la vigencia de la empresa (`issued_by` nulo, `display_id` de la pantalla). `invalid_device` = credencial desconocida o revocada; `forbidden` = sucursal o empresa desactivada.
- `fn_revoke_qr_display(p_display_id)`: invalida la credencial y revoca los QR vigentes que esa pantalla emitió. Todo se audita en `audit_logs` sin hashes ni secretos.
- La app guarda la credencial en una **cookie httpOnly** (`qr_display`, `sameSite=strict`, ruta `/api/qr/display`, 400 días): la página nunca la ve. El canje tiene límite de 8 intentos por IP cada 5 minutos (en memoria de cada instancia) además de los 50 bits del código.

## Pendiente de definir antes de producción

- Política de retención de coordenadas y de `attendance_attempts`.
- ~~Detección de jornadas abiertas demasiado tiempo (`missing_check_out`).~~ Hecho en etapa 6A (pg_cron, cada hora, umbral de 16 h confirmado el 1-dic-2026).
- ~~Límite de colaboradores por plan aplicado en el flujo de invitación.~~ Hecho en etapa 4B (`employee_limit_reached`).

## fn_daily_attendance (migración 20261205201022)

Devuelve además `off_schedule`: la entrada del día local quedó fuera de la ventana del horario (inicio - 4 h, fin). En ese caso no se calcula retardo. Se excluye lo que pertenece a la jornada nocturna del día anterior. Prueba: caso 45 (`supabase/tests/10_daily_off_schedule_tests.sql`).


> **Reporte de asistencia (8 dic 2026):** `fn_attendance_report` devuelve `off_schedule` y solo calcula retardo si la entrada cae en la ventana del horario `[inicio − 4 h, fin)`, igual que `fn_daily_attendance`. El Excel/CSV de asistencia diaria agrega la columna «Fuera de horario».
>
> **Comisiones en reportes (14 dic 2026):** `fn_attendance_report` devuelve además `commission_id` y `commission_destination` (tomados de la entrada de la jornada) y `fn_attendance_summary` devuelve `commission_days`. Migración `20261214120000_commission_in_reports.sql`, pruebas 49a–49f. El Excel/CSV agrega «En comisión» y «Días en comisión».

### Comisiones (migración `20261212110000_commissions.sql`, prueba 48)

- **Tabla `commissions`** (solo lectura para el cliente, RLS; se escribe con `fn_*`): colaborador, destino (`destination_name`, `dest_lat`, `dest_lng`, `radius_m` 10–5000), `timezone`, fechas inclusivas (`starts_on`–`ends_on`, máximo 121 días), `status` (`active | cancelled`; «programada / en curso / terminada» se derivan de las fechas), `notes`, y quién/cuándo/por qué se canceló (motivo ≥ 10 caracteres). Restricción `commissions_no_overlap` (`EXCLUDE USING gist`): un colaborador no puede tener dos comisiones activas que se traslapen (`23P01` → `commission_overlap`). Auditoría con `tg_audit`. Llave foránea compuesta `(employee_id, company_id)`.
- **`attendance_events.commission_id`** (nulo si el registro no fue en comisión), con llave compuesta `(commission_id, company_id)`.
- **Funciones**: `fn_create_commission(...)` y `fn_cancel_commission(p_id, p_reason)` (admin, o supervisor con alcance sobre el colaborador vía `app_can_supervise_employee`; errores `forbidden`, `employee_inactive`, `invalid_destination | invalid_coordinates | invalid_radius | invalid_timezone | invalid_dates`, `commission_overlap`, `reason_required`, `already_cancelled`). `fn_update_commission_dates(p_id, p_starts_on, p_ends_on, p_reason)` (migración `20261215080000_commission_edit_dates.sql`; motivo ≥ 10, guarda `edited_by`/`edited_at`/`edit_reason`; errores `reason_required`, `commission_cancelled`, `commission_finished`, `invalid_dates`, `no_changes`, `dates_exclude_events` —los días con registros no se pueden quitar—, `commission_overlap`, `forbidden`). `app_active_commission(empleado, instante)` es interna (sin EXECUTE para la API).
- **`fn_register_attendance`** (re-creada con el mismo cuerpo más la rama de comisión): con una comisión vigente (fecha local en la zona de la comisión) el método efectivo es **solo GPS**, la geocerca es el destino con su radio, la zona horaria es la de la comisión, no se exige QR y el evento guarda `commission_id`. Los retardos se siguen calculando con la zona de la sucursal (el horario es de la sucursal). Sin comisión vigente el comportamiento es idéntico al anterior (los códigos de respuesta no cambian; la respuesta aceptada agrega `commission_id`).
- **`fn_my_attendance_state`**: agrega `commission` (id, destino, coordenadas, radio, zona, fechas, `arrived`) o `null`; con comisión, `method` es `gps` y `timezone` la de la comisión.



## Turno especial de comisión (migración 20261215090000)
- `schedules.is_special boolean` (oculto en Horarios) y `commissions.shift jsonb` (`schedule_id`, `assignment_id`, `created_ids`, `snapshot`, `from`, `from_start`).
- `fn_set_commission_shift(p_id, p_start_time, p_end_time, p_break_minutes, p_tolerance_minutes, p_days)` y `fn_clear_commission_shift(p_id)`: SECURITY DEFINER, solo quien supervisa al colaborador; errores `invalid_shift`, `no_shift`, `commission_cancelled`, `commission_finished`, `original_schedule_inactive`, `shift_conflict`.
- `fn_cancel_commission` y `fn_update_commission_dates` ahora quitan/reaplican el turno. Auxiliares internos `app_commission_shift_from/apply/revert/reapply` (sin EXECUTE para clientes).
