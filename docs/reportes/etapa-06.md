## Reporte etapa 06 (5A) — Checador con GPS

### Hecho y verificado
- **`/inicio` con datos reales** (`fn_my_attendance_state` desde Server Component): nombre, sucursal, método, estado (Sin jornada / Trabajando / En descanso, con ícono y texto), último movimiento en hora de la sucursal y solo las acciones que permite el servidor.
- **Reloj con hora del servidor** (`LiveClock`): aplica la diferencia entre `server_now` y el reloj del dispositivo, en la zona de la sucursal. Verificado: con un `server_now` fijo, el reloj mostró esa hora (16:09:20) aunque el equipo tenía otra.
- **`useGeolocation`**: `enableHighAccuracy`, `timeout` 15 s, `maximumAge` 0; estados solicitando / concedido / denegado / no disponible / tiempo agotado; muestra la precisión en metros; instrucciones para reactivar el permiso en Android y iPhone. 10 pruebas unitarias.
- **`POST /api/attendance`** (`src/lib/attendance/handler.ts`): Zod, verificación de origen, sesión del usuario (no service role), límite de 6 por minuto por usuario, llama a `fn_register_attendance` y valida su respuesta; HTTP 200 aceptado/repetido, 401, 403, 409 (duplicado/secuencia), 422 (GPS, geocerca, QR), 429, 502/503. 12 pruebas unitarias + 3 E2E sin sesión (401, 400, 403).
- **Flujo de registro** (`CheckInPanel`): llave `crypto.randomUUID()` al pulsar; bloqueo de doble clic; ubicación → envío → confirmación **solo con `ok: true`** (tipo, hora oficial en la zona de la sucursal, método); error de red / tiempo agotado / 5xx → "No se pudo confirmar el registro" + **Reintentar con la misma llave**; rechazos con el `message` del servidor, ícono y acción sugerida; vibración y anuncio `aria-live` al confirmar. 5 pruebas de componente (doble y triple clic = 1 solicitud; reintento con la misma llave → `replayed`; rechazo; permiso denegado no envía nada; acciones según estado).
- **`/historial`**: esta semana, este mes o rango (máx. 92 días), agrupado por día en la hora de la sucursal, eventos anulados tachados con su motivo, registros manuales con motivo, paginación de 40.
- **Integración contra la base de datos real** (`checador-dev`, colaborador de prueba, todo revertido): dentro → `accepted`; fuera → `outside_geofence`; sin GPS → `gps_required`; precisión 500 m → `gps_low_accuracy`; salida sin entrada → `invalid_sequence`; segunda entrada → `duplicate_event`; reintento con misma llave → `replayed` con **el mismo `event_id`**; descanso, fin y salida aceptados; 4 eventos en total. Las respuestas reales quedaron como fixtures (`tests/unit/attendance-cloud-fixtures.test.ts`). Además, la prueba SQL 07 cubre el mismo flujo en local.
- **Tiempo de respuesta** (20 registros seguidos, medidos dentro de la base en la nube): p50 ≈ 0.57 ms, p95 ≈ 0.85 ms, máximo 1.99 ms.
- **Capturas en móvil (Pixel 7)**: `docs/reportes/img/etapa-06-confirmacion.png` y `etapa-06-rechazo-geocerca.png`, sin desbordamiento horizontal (412 = 412).

### Resultado de comandos
lint: ✅  typecheck: ✅  build: ✅  test: 181/181  test:db: 24/24  e2e: 113 pasaron, 16 omitidas (requieren cuentas de prueba)

### PENDIENTE / simulado
- **E2E con sesión real** (`tests/e2e/checador.spec.ts`: fuera ❌, entrada con doble clic = 1 evento, descanso, fin, salida): escrito pero **omitido aquí**, porque este entorno no llega a supabase.co. Se corre con `E2E_COLLABORATOR_EMAIL/PASSWORD` y `E2E_GEOFENCE_LAT/LNG` contra el proyecto de pruebas.
- **Tiempo de punta a punta < 3 s**: solo se midió dentro de la base (≈ 1 ms). Falta medir celular → Vercel → Supabase; la prueba E2E anterior sirve para eso.
- **Capturas**: muestran el componente real con las respuestas **reales** de la base reproducidas por Playwright (el navegador de aquí no puede llegar a Supabase). La interfaz es la misma que verá el colaborador, pero no es una sesión real.
- **Método QR o GPS + QR**: el botón muestra el aviso "el lector de QR todavía no está disponible"; el servidor responde `qr_required`. Se completa en la etapa 5B.
- `/perfil` sigue con datos de ejemplo (no es parte de esta etapa).
- El límite de 6 por minuto vive en la memoria de cada instancia de Vercel (igual que en la etapa 4).

### Riesgos o decisiones que requieren aprobación
- Los mensajes de rechazo vienen de la base de datos y son genéricos (p. ej. "estás fuera del área autorizada"), sin la distancia. Si quieres mostrar a cuántos metros está la persona, habría que hacer una migración nueva.
- Sin conexión no se guarda nada en cola (regla del proyecto): la persona debe pulsar Reintentar al recuperar la señal.

### Cómo probarlo manualmente
1. Como admin, configura la geocerca de tu sucursal con "Usar mi ubicación actual" (método GPS).
2. Entra con la cuenta de un colaborador desde el celular → Inicio → "Registrar entrada" → acepta el permiso de ubicación.
3. Verás "Entrada registrada" con la hora oficial. Pulsa "Listo": el estado cambia a "Trabajando" y aparecen "Iniciar descanso" y "Registrar salida".
4. Prueba alejándote más allá del radio: debe salir "Fuera de la sucursal" y no registrarse nada.
5. Activa el modo avión y pulsa un botón: "No se pudo confirmar el registro" → desactívalo → "Reintentar" (no se duplica).
6. Abre "Mi historial" y cambia entre semana, mes y rango.
