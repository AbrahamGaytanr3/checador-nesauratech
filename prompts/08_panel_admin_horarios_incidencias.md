# Etapa 6A — Panel administrativo, horarios, incidencias y correcciones

Requisito: etapa 5B aprobada.

## Objetivo
Dar al administrador y al supervisor visibilidad diaria, administración de horarios y un flujo de incidencias y correcciones auditadas (RF-11 a RF-14; RN-07, RN-08).

## Tareas
1. **Horarios** (`/horarios`): CRUD de horarios (nombre, sucursal opcional, inicio, fin, minutos de descanso, tolerancia, días de la semana). Indicar visualmente “Cruza medianoche” cuando `end_time <= start_time`. Asignación a colaboradores con vigencia (`effective_from`, `effective_to`), sin traslapes para el mismo colaborador (valida en servidor; si hace falta, crea una **nueva migración** con una restricción o trigger y su prueba SQL).
2. **Panel** (`/panel`): indicadores del día en la zona de la sucursal seleccionada — personal activo, presentes, en descanso, retardos, sin registro, incidencias abiertas. Tabla del día: colaborador, horario, entrada, estado actual, método, acción (ver detalle). Gráfica semanal simple de asistencias (SVG o librería ligera). Datos por consulta del servidor respetando RLS. Actualización cada 60 s o botón “Actualizar”.
3. **Detalle de colaborador**: historial con eventos anulados, intentos rechazados recientes (motivo, distancia, precisión — sin coordenadas), incidencias.
4. **Incidencias** (`/incidencias`): listado filtrable (tipo, estado, sucursal, fechas); resolver/descartar con nota.
5. **Jornadas incompletas**: nueva migración con función `fn_detect_open_shifts(p_hours integer default 16)` que cree incidencias `missing_check_out` para jornadas abiertas más de N horas (sin duplicarlas) + prueba SQL. Programarla con `pg_cron` si está disponible en el proyecto; si no, documentar alternativa (Edge Function programada) y marcar como PENDIENTE.
6. **Correcciones** desde el detalle: “Anular evento” y “Agregar registro manual” mediante `fn_correct_attendance`, con modal que exige motivo (≥ 10 caracteres), confirma la acción y muestra el resultado. Nunca editar ni borrar eventos directamente.
7. **Bitácora** (`/auditoria`, solo admin): consulta de `audit_logs` con filtros y vista antes/después legible.

## Pruebas obligatorias
- SQL: nuevas migraciones con sus pruebas (traslapes de horario, jornadas abiertas, turno nocturno 22:00–06:00 con entrada a las 22:20 y salida a las 06:05 del día siguiente).
- Integración: supervisor fuera de alcance no puede corregir; motivo corto rechazado.
- E2E: admin anula un evento y agrega uno manual; el colaborador ve el cambio en su historial; aparece en la bitácora.

## Entrega
Reporte de etapa.
