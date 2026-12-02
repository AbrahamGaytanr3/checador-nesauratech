# Etapa 8 — Ausencias, vacaciones, permisos y festivos

Requisito: etapas 6B y 7 aprobadas. Alcance acordado con el usuario el 2-dic-2026 (no estaba en el plan original).

## Reglas de negocio acordadas
1. **Un día de descanso, vacación, permiso, incapacidad o festivo no genera falta ni incidencia.** Los días de descanso semanal ya salen del horario (`days_of_week`); esta etapa cubre el resto.
2. **Tipos de ausencia** (`absence_type`): vacación, falta (injustificada, solo la captura la gestión), permiso con goce, permiso sin goce, incapacidad. Los **festivos** son un calendario aparte, no una ausencia.
3. **Festivos oficiales de México**: calendario de días de descanso obligatorio del art. 74 de la Ley Federal del Trabajo, calculado por regla (1 ene; 1.er lunes de feb; 3.er lunes de mar; 1 may; 16 sep; 3.er lunes de nov; 25 dic; y 1 oct cada 6 años: 2024, 2030…). Aplican a todas las sucursales.
4. **Festivos propios**: el administrador (toda la empresa o una sucursal) y el supervisor (solo su sucursal) pueden agregar y quitar días festivos adicionales (p. ej. por contrato).
5. **Flujo**: el colaborador **solicita** vacación, permiso con/sin goce o incapacidad (estado `pendiente`); la gestión (admin, o supervisor de su sucursal) **aprueba o rechaza** (rechazo con motivo ≥ 5 caracteres). La gestión también puede **registrar directamente** cualquier tipo (queda aprobado). Solo las ausencias **aprobadas** cuentan.
6. **Incapacidad**: el colaborador puede adjuntar un **PDF de comprobante** (≤ 5 MB, bucket privado). Es dato de salud: solo lo ven el propio colaborador y la gestión con alcance sobre él; nunca se borra ni se guarda diagnóstico, solo el archivo.
7. Una persona no puede tener dos ausencias pendientes/aprobadas que se traslapen.
8. Al aprobar o registrar una ausencia, las faltas automáticas (`missing_check_in`) abiertas de esas fechas se descartan con nota. Las faltas futuras ya no se generan.
9. **Si el colaborador registra entrada en un día especial** se permite y se **marca en el reporte** («Trabajó en festivo/vacación…»).
10. **Reportes y Excel**: nueva hoja «Ausencias y festivos»; el resumen suma días por tipo; la asistencia diaria marca el día especial.

## Entregables
Migración + pruebas SQL (permisos, traslapes, alcance, festivos, integración con faltas, reportes); pantallas de gestión y de solicitud; reporte de etapa `docs/reportes/etapa-10.md`.

## Criterios de aceptación
Festivos 2026 y 2030 correctos; supervisor no gestiona otra sucursal; el PDF solo lo lee quien debe; una falta ya no se genera en un día cubierto; los reportes cuadran con un dataset calculado a mano; 0 accesos cruzados (matriz de la etapa 7 sigue en 0).
