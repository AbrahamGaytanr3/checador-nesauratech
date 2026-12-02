## Reporte etapa 8 — Vacaciones, permisos, incapacidades y festivos

### Hecho y verificado
- **Base de datos** (`supabase/migrations/20261202205046_absences_holidays.sql`, aplicada en `checador-dev` y verificada con `list_migrations`): tablas `absences` y `branch_holidays` (RLS, auditoría, sin traslapes), festivos oficiales de México por regla (LFT art. 74), flujo solicitar → aprobar/rechazar/cancelar, registro directo, bucket privado de comprobantes PDF y reportes ampliados. Detalle en `docs/BASE_DE_DATOS.md`.
- **Pruebas SQL** (`supabase/tests/09_absences_holidays_tests.sql`, casos 38–44, más la matriz de permisos de la prueba 03): festivos 2024–2030 correctos, alcance de admin y supervisor, traslapes, permisos cruzados entre sucursales y empresas, faltas automáticas que respetan días cubiertos, reportes contra un dataset calculado a mano, políticas de storage (nadie borra ni modifica un comprobante; otros no lo ven) y `anon` sin acceso.
- **Pantallas**: `/ausencias` (gestión: aprobar, rechazar, cancelar, registrar), `/festivos` (calendario oficial por año + festivos propios), `/permisos` (colaborador: solicitar, cancelar pendientes, ver sus ausencias y próximos festivos), panel con «Vacación / Festivo / …» en lugar de «Sin registro» y marca «Trabajó en …».
- **Comprobante PDF**: validación de tamaño (≤ 5 MB) y firma `%PDF-` en el servidor, subida con la sesión del usuario y descarga por `GET /api/ausencias/:id/comprobante` (sesión + RLS, `no-store`, `nosniff`); sin sesión → 401 (e2e).
- **Excel/CSV**: nueva hoja «Ausencias y festivos», columnas de días por tipo en el resumen y columna «Día especial» en la asistencia diaria.
- Los días de descanso, vacación, permiso, incapacidad y festivo **no generan incidencia** (acordado el 2-dic-2026); trabajar en uno se permite y se marca en el reporte.

### Resultado de comandos
lint: ✅  typecheck: ✅  test: 247/247  test:db: todas las pruebas pasan (casos 1–44; el 15 se omite solo cerca de medianoche)  e2e: 227 pasan, 22 omitidas (requieren sesión real), 0 fallan  security:secrets: ✅

### PENDIENTE / simulado
- **Sin sesión real**: las pantallas nuevas y el Excel no se recorrieron con un usuario ni se abrió un `.xlsx` en Excel (este entorno no inicia sesión contra Supabase).
- **PDF real** no subido al bucket desde la app; solo validado en SQL y unitarias.
- Gestión no puede adjuntar un PDF a una ausencia ya creada (la función existe, sin pantalla).
- PDFs huérfanos si la función rechaza después de subir (privados, sin acceso).
- Un festivo propio agregado después no descarta faltas ya generadas de ese día.
- Resto de pendientes anteriores (`docs/PENDIENTES.md` §7): carga HTTP, dispositivos reales, `/perfil` con datos de ejemplo, contraseñas filtradas.

### Riesgos o decisiones que requieren aprobación
- El comprobante médico es dato sensible: incluirlo en el aviso de privacidad.
- La regla del 1 de octubre (cada 6 años) y los lunes de feriado se calculan por regla; confirmar con tu contador/legal que coincide con tu contrato.

### Cómo probarlo manualmente
1. Como admin, abre `/festivos`, revisa el año y agrega un festivo propio de una sucursal.
2. Como colaborador, abre «Ausencias» (`/permisos`), solicita una incapacidad con un PDF pequeño.
3. Como supervisor de su sucursal, abre `/ausencias`, ábrela, mira el comprobante y apruébala.
4. En `/panel` con esa fecha, el colaborador debe mostrar «Incapacidad», no «Sin registro»; en `/incidencias` no debe haber falta ese día.
5. En `/reportes`, descarga el Excel y revisa la hoja «Ausencias y festivos» y las columnas nuevas del resumen.
