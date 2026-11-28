# Etapa 6B + 7 — Reportes, exportación a Excel y pruebas de seguridad

Requisito: etapa 6A aprobada.

## Parte A — Reportes (RF-15)
1. `/reportes` con filtros: periodo (hoy, semana, quincena, mes, rango), sucursal, colaborador, tipo de incidencia.
2. Reportes:
   - **Asistencia diaria por colaborador**: fecha (zona de la sucursal), entrada, inicio/fin de descanso, salida, horas trabajadas (descontando descansos), retardo (min), estado (completa/incompleta), método, correcciones.
   - **Resumen por periodo**: días trabajados, retardos, minutos de retardo acumulados, jornadas incompletas, horas totales.
   - **Incidencias** del periodo.
3. El cálculo se hace en el servidor: crea una **vista o función SQL nueva** (migración + prueba SQL) que agrupe eventos en jornadas, considerando turnos que cruzan medianoche (la jornada pertenece al día de la entrada) y excluyendo eventos anulados.
4. **Exportación a Excel** (`exceljs`) desde Route Handler: hoja por reporte, encabezados en español, fechas en formato local, columnas con ancho adecuado, fila de filtros aplicados y fecha de generación. También CSV. Respeta RLS (usa el cliente de sesión).
5. Los supervisores solo exportan lo que pueden ver.

## Parte B — Pruebas de seguridad y funcionamiento (Etapa 7)
Ejecuta y documenta cada punto de `docs/CHECKLIST_PRUEBAS.md` §“Seguridad”:
1. Matriz de acceso automatizada (E2E o integración): para cada rol (admin A, supervisor A1, colaborador A, admin B) intenta leer/escribir cada recurso de la otra empresa y de otros alcances. Resultado esperado: 0 accesos cruzados.
2. Revisión de secretos: busca claves en el repositorio y en el bundle del cliente (`.next/static`) — `SUPABASE_SERVICE_ROLE_KEY` no debe aparecer.
3. Encabezados de seguridad en `next.config`: CSP (permitir Supabase y lo necesario para cámara/QR), `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (`geolocation=(self), camera=(self)`).
4. `npm audit --omit=dev` sin vulnerabilidades altas/críticas (o justificadas).
5. Validación de entradas: envía cuerpos malformados a todos los Route Handlers (Zod debe rechazar con 400 sin filtrar detalles internos).
6. Prueba de carga ligera del registro (p. ej. `autocannon` o k6 contra entorno de pruebas, 50 usuarios simultáneos distintos): reporta p50/p95 y errores; confirma 0 duplicados.
7. Compatibilidad: Chrome Android, Safari iOS, Chrome/Edge escritorio. Lista lo verificado manualmente y lo pendiente.

## Criterios de aceptación
Reportes cuadran contra un conjunto de datos de prueba calculado a mano (incluye un turno nocturno y una corrección). Matriz de seguridad con 0 accesos cruzados. Defectos críticos abiertos: 0.

## Entrega
Reporte de etapa + `docs/REPORTE_SEGURIDAD.md` con resultados y evidencias.
