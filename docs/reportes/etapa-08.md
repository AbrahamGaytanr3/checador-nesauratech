## Reporte etapa 08 — Panel administrativo, horarios, incidencias y correcciones (etapa 6A)

Prompt: `prompts/08_panel_admin_horarios_incidencias.md`. Fecha: 30 de noviembre de 2026.
Migraciones nuevas: `20261201045430_schedules_incidents.sql`, `20261201045431_open_shifts_cron.sql` y `20261201062715_missing_check_ins.sql` (faltas, agregada tras tu decisión del 1-dic). Ya están aplicadas en `checador-dev`, con la misma versión en el repositorio y en Supabase.

### Hecho y verificado

- **Base de datos** (detalle en `docs/BASE_DE_DATOS.md`): pruebas SQL 25–31 en `supabase/tests/05_schedules_incidents_tests.sql`.
  - Asignaciones sin traslape (`EXCLUDE` gist). No se permiten horarios de otra sucursal ni desactivados. → 25, 26
  - `fn_daily_attendance`: turno nocturno 22:00–06:00. Una entrada a las 22:20 y una salida a las 06:05 del día siguiente cuentan como una sola jornada `finished` con 20 min de retardo. → 27
  - `fn_detect_open_shifts` + pg_cron cada hora; no duplica incidencias y no la puede ejecutar un usuario. → 28, 29
  - Supervisor de sucursal: no ve incidencias, asignaciones ni la asistencia diaria de otra sucursal. Tampoco puede anular, agregar ni resolver allí, ni actualizar incidencias directamente. → 30
  - Motivo < 10 y nota < 5 se rechazan. `resolved_by` lo asigna el servidor y todo queda en `audit_logs`. → 31
  - Comprobado también en la base real (transacción revertida): traslape bloqueado, turno nocturno correcto, 1 jornada abierta detectada y supervisor sin acceso a otra sucursal.
- **Faltas** (decisión del 1-dic): `fn_detect_missing_check_ins` + pg_cron cada hora crea una incidencia «Falta (sin entrada)» por colaborador y día cuando su turno terminó sin entrada. No duplica, respeta días de descanso, bajas y turnos nocturnos sin terminar, y no recrea una falta descartada. → pruebas 32–33. En la nube (revertido): registró 2 faltas (29 y 30 nov) y 0 al repetir.
- **`/horarios`**:
  - Lista real con un aviso «Cruza medianoche» (icono + texto) y el número de personas asignadas.
  - Alta en `/horarios/nuevo`; edición, desactivación y lista de asignados en `/horarios/[id]`. La vista previa de «Cruza medianoche» aparece al escribir las horas.
  - Validación Zod (`scheduleSchema`) y escritura solo para admin (RLS).
- **Asignación de horarios** en la ficha del colaborador: asignar con vigencia desde/hasta y terminar una vigencia. El traslape lo rechaza la base y se muestra en español.
- **`/panel`**: datos reales de `fn_daily_attendance`.
  - Fecha y sucursal en la URL (`?sucursal=&fecha=`). El día se calcula en la zona de la sucursal elegida.
  - 6 indicadores: personal activo, presentes, en descanso, retardos, sin registro, incidencias abiertas.
  - Tabla con horario, entrada, retardo, estado (icono + texto), método y «Ver detalle».
  - Gráfica SVG de los últimos 7 días con texto alternativo.
  - Se actualiza sola cada 60 s (solo con la pestaña visible) y tiene el botón «Actualizar».
- **Selector de sucursal del encabezado**: ahora filtra; navega con `?sucursal=` y cada página lo vuelve a validar con RLS.
- **Ficha del colaborador** (`/personal/[id]`):
  - Asistencia de los últimos 31 días, con anulados tachados y su motivo.
  - Intentos rechazados (motivo, distancia, precisión; sin coordenadas).
  - Incidencias.
- **Correcciones**:
  - «Anular» y «Agregar registro manual» abren un modal que exige motivo ≥ 10 (Zod + servidor) y muestra el resultado del servidor en el mismo modal.
  - La hora manual se escribe en la zona de la sucursal y se convierte a UTC en el servidor.
  - Todo pasa por `fn_correct_attendance`; nunca se edita ni borra un evento.
- **`/incidencias`**:
  - Filtros por estado (abiertas por omisión), tipo, sucursal y fechas.
  - «Atender» → resuelta o descartada con nota ≥ 5, vía `fn_resolve_incident`.
- **`/auditoría`** (solo admin; también protegida en el proxy y por RLS):
  - Filtros por sección y fechas, paginación de 50.
  - Antes → después legible: campos traducidos, se ocultan IDs y hashes, se muestran nombres de quién hizo el cambio y del colaborador.
  - Nuevo elemento «Auditoría» en el menú, visible solo para admin.
- **Unitarias** (`tests/unit/ops.test.ts`, 14 casos): esquemas, conversión de hora local ↔ UTC (incluido el horario de verano de Tijuana), indicadores del panel, validación de la respuesta RPC, mapeo de errores y diff de auditoría.
- **E2E**: rutas nuevas sin sesión → `/login` (incluida `/auditoria`, que faltaba en el proxy y se corrigió). Flujo real de correcciones escrito en `tests/e2e/panel.spec.ts`, omitido sin cuentas.
- **Corrección previa** (`ddd0f61`): `connection()` en `createSupabaseServerClient` para el error de producción «Date.now() while prerendering».

### Resultado de comandos

lint: ✅  typecheck: ✅  test: 222/222  test:db: 32 pasan + caso 15 omitido por diseño (corre cerca de medianoche; pasó en la corrida anterior)  e2e: 128 pasan, 22 omitidas (requieren sesión real), 0 fallan  build: ✅

### PENDIENTE / simulado

- **Revisión visual con datos reales** de panel, horarios, incidencias, auditoría y ficha: no se hizo, porque este entorno no puede iniciar sesión contra Supabase. Están compiladas y su lógica está probada, pero falta el recorrido manual.
- **E2E de correcciones con sesión real** (`tests/e2e/panel.spec.ts`): escrita y omitida. Necesita `E2E_CORRECTIONS_FLOW=1`, las cuentas de prueba y `E2E_COLLABORATOR_EMPLOYEE_ID`.
- `/reportes` y `/perfil` siguen con datos de ejemplo (etapa 6B).

### Riesgos o decisiones que requieren aprobación

- ~~Umbral de jornada abierta~~: 16 h, confirmado.
- ~~Faltas como incidencias~~: sí, implementado.
- **Vacaciones, permisos y festivos** no existen todavía: esos días generan falta y se descartan a mano. ¿Se agregan en una etapa futura?
- **Ventana de entrada del turno**: desde 4 h antes del inicio programado. Una entrada más temprana cuenta para el día anterior o queda «sin horario».
- La gráfica semanal hace 7 consultas por carga. Está bien para PYMES; revisarlo en la etapa 7 si crece.

### Cómo probarlo manualmente

1. Como admin, crea en `/horarios/nuevo` un horario 22:00–06:00 y verifica que aparezca «Cruza medianoche».
2. En `/personal/<colaborador>` asígnalo desde hoy. Asigna otro con fechas encimadas: debe rechazarse con un mensaje en español.
3. Registra una entrada con el colaborador y revisa en `/panel` que aparezca «Trabajando», con retardo si aplica. Cambia la sucursal en el encabezado y la fecha.
4. En la ficha, «Agregar registro manual» con motivo «corto» → error. Con un motivo válido → aparece como «Manual».
5. «Anular» un registro con motivo → queda tachado con su motivo. El colaborador lo ve así en `/historial`.
6. En `/incidencias`, atiende una incidencia con nota y verifica en `/auditoria` el cambio de estado y el registro manual.
7. Entra como supervisor de una sucursal: no debe ver ni corregir a personal de otra sucursal, ni ver «Auditoría».
