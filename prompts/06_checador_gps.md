# Etapa 5A — Checador con GPS

Requisito: etapa 4B aprobada. Lee `docs/BASE_DE_DATOS.md` (contrato de `fn_register_attendance`) y los flujos del Doc 03.

## Objetivo
El colaborador registra entrada, inicio/fin de descanso y salida con validación GPS **en el servidor**, con mensajes claros y sin duplicados (RF-07, RF-09, RF-10; RN-01 a RN-05).

## Tareas
1. **Inicio del colaborador** (`/inicio`) conectado a `fn_my_attendance_state()` desde un Server Component: nombre, sucursal, método, estado actual, último movimiento con hora de la sucursal, acciones permitidas. El reloj muestra la hora de la sucursal calculada a partir de `server_now` (corrige la desviación del reloj del dispositivo).
2. **Hook `useGeolocation`**: `getCurrentPosition` con `enableHighAccuracy: true`, `timeout` 15 s, `maximumAge: 0`. Estados: solicitando, concedido, denegado, no disponible, tiempo agotado. Muestra precisión en metros. Si el permiso está denegado, instrucciones para Android/iOS para reactivarlo.
3. **Route Handler `POST /api/attendance`** (servidor): valida cuerpo con Zod, llama `fn_register_attendance` con el cliente de sesión del usuario (no service role), mapea la respuesta y devuelve HTTP 200 con `{ok, code, message, ...}` o 4xx según el caso. Rate limit por usuario (p. ej. 6 por minuto).
4. **Flujo de registro** en el cliente:
   1. Al pulsar el botón se genera `idempotency_key = crypto.randomUUID()` y se guarda mientras dure el intento.
   2. Se obtiene la ubicación; se envía; el botón queda bloqueado con spinner.
   3. Solo con `ok: true` se muestra la **pantalla de confirmación** (tipo de evento, hora del servidor en la zona de la sucursal, método) y se refresca el estado.
   4. En error de red/timeout: mensaje “No se pudo confirmar el registro…” y botón **Reintentar** que reutiliza la misma `idempotency_key` (el servidor responde `replayed` si ya se había guardado).
   5. Rechazos: mostrar `message` del servidor con ícono y la acción sugerida.
5. **Mi historial** (`/historial`): lista cronológica por día con filtros (esta semana, este mes, rango), mostrando eventos anulados tachados con su motivo. Paginación.
6. Vibración corta (`navigator.vibrate`) y anuncio `aria-live` al confirmar.

## Pruebas obligatorias
- Unitarias: hook de geolocalización (todos los estados), mapeo de códigos, generación/reutilización de la llave de idempotencia.
- Integración del handler contra la BD de pruebas: dentro, fuera, precisión baja, sin GPS, secuencia inválida, duplicado, reintento con misma llave.
- E2E (Playwright con `context.setGeolocation` y permisos): entrada dentro de la geocerca ✅, fuera ❌ con mensaje, descanso, fin, salida; doble clic rápido produce **un solo** evento.
- Medir y reportar el tiempo de respuesta del registro (p50/p95 de 20 intentos en local). Objetivo < 3 s.

## Criterios de aceptación
Todo lo anterior en verde. Ningún evento se muestra como registrado sin respuesta `ok: true` del servidor.

## Entrega
Reporte de etapa + capturas de confirmación exitosa y de rechazo por geocerca en móvil.
