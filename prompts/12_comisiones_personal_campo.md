# Etapa 11 — Comisiones y personal en campo (primera entrega: comisión + llegada validada)

Requisito: etapas 1–8 y 10 cerradas. Origen: videollamada del dueño con el cliente piloto (9-dic-2026). Alcance de la **primera entrega** acordado con el dueño el 12-dic-2026. **Sin rastreo del recorrido**: el «modo viaje» y la retención de puntos quedan para una segunda entrega, después de la revisión legal.

## Decisiones del dueño (12-dic-2026)
1. **Alcance**: comisión + llegada validada. Sin rastreo del viaje.
2. **Recorrido** (segunda entrega, no se programa ahora): «con huecos posibles» (PWA, solo con la app abierta); no se contempla app nativa.
3. **Validación**: durante una comisión, entrada, descanso y salida se validan **siempre contra el destino de la comisión**.
4. **Permisos**: el administrador crea comisiones para cualquier colaborador de su empresa; el supervisor **solo para colaboradores dentro de su alcance** (`app_can_supervise_branch`).
5. **Zona horaria**: se elige al crear la comisión (por defecto, la de la sucursal del colaborador).
6. El colaborador registra **al llegar** al destino (no al salir de casa).

## Reglas de negocio — CONFIRMADAS por el dueño el 12-dic-2026 (A, B y C)
A. **La llegada es la primera entrada validada en el destino.** No hay evento nuevo de «llegada»: el `check_in` registrado dentro de la geocerca de la comisión es la llegada, y la comisión guarda `arrived_at` (se calcula de ese evento).
B. **Durante los días de la comisión no se exige el QR de la sucursal**: el método efectivo es solo GPS contra el destino (el QR es de la sucursal y el colaborador no está ahí).
C. **Mientras la comisión esté vigente (entre su fecha de inicio y fin, en la zona horaria de la comisión), el colaborador no registra en su sucursal habitual**: toda marcación se valida contra el destino. Si necesita volver a la sucursal antes de que termine, la gestión cancela o acorta la comisión.

## Modelo (implementado en `supabase/migrations/20261212110000_commissions.sql`; el estado guardado es solo `active`/`cancelled` y las fases «programada / en curso / terminada» se derivan de las fechas)
- Tabla `commissions`: `id`, `company_id`, `employee_id`, `destination_name`, `dest_lat`, `dest_lng`, `radius_m`, `timezone`, `starts_on`, `ends_on`, `status` (`scheduled`, `active`, `completed`, `cancelled` — derivado de fechas salvo `cancelled`), `notes`, `created_by`, `cancelled_by`, `cancel_reason`, `created_at`. Llaves foráneas compuestas `(id, company_id)`, sin traslape de fechas por colaborador.
- `attendance_events.commission_id` (nulo si no es de una comisión) para que el reporte distinga los registros.
- Funciones nuevas `SECURITY DEFINER`: `fn_create_commission(...)`, `fn_cancel_commission(p_id, p_reason)` (motivo ≥ 10 caracteres). Auditoría con el mismo disparador que el resto de tablas.
- **Cambio en `fn_register_attendance`** (la función más delicada): si el colaborador tiene una comisión vigente, la validación de ubicación usa el destino y su radio, la zona horaria es la de la comisión, el QR no se exige y el evento queda con `commission_id`. Los códigos de respuesta existentes no cambian (`outside_geofence`, `gps_required`, etc.). Toda la lógica sigue en el servidor.
- `fn_my_attendance_state()` devuelve la comisión vigente (destino, fechas, si ya llegó) para que la pantalla lo muestre.
- RLS: la gestión con alcance ve las comisiones de su empresa; el colaborador solo las suyas; nadie escribe directo en la tabla.

## Pantallas
- Admin y supervisor: **Comisiones** (lista, crear con destino en mapa y radio como en la geocerca, cancelar con motivo) y botón «Compartir por WhatsApp» (enlace `wa.me` con texto y dirección de la app; el enlace no da acceso, hay que iniciar sesión).
- Colaborador: en Inicio, tarjeta «Comisión en [destino] del [fecha] al [fecha]»; el botón de registro valida contra el destino y muestra siempre el `message` del servidor.
- Reportes y Excel: marcar los registros hechos en comisión y mostrar el destino.

## Fuera de alcance (no programar)
Rastreo del viaje, puntos de control, modo viaje, retención de puntos, registro sin conexión diferido, solicitud posterior sin internet y envío automático por WhatsApp Business. Si el cliente los pide, es una segunda entrega con aviso de privacidad y consentimiento actualizados y revisión legal (LFPDPPP).

## Entregables
Migración + pruebas SQL (`supabase/tests/13_commissions_tests.sql`: alcance del supervisor, traslapes, validación contra destino dentro y fuera, zona horaria distinta, comisión cancelada, no se rompe el registro normal, auditoría, RLS entre empresas); pruebas unitarias; E2E de pantallas públicas y, con sesión real si hay cuentas de prueba, del flujo; reporte `docs/reportes/etapa-11.md` con lo verificado y lo PENDIENTE. La migración se aplica primero a `checador-dev`; a `checador-prod` solo con aprobación del dueño.

## Criterios de aceptación
Un colaborador con comisión vigente solo registra dentro del destino; fuera del destino se rechaza con el mensaje del servidor; sin comisión todo funciona exactamente como antes; el supervisor no crea comisiones fuera de su alcance; una empresa no ve las comisiones de otra; las pruebas SQL existentes siguen en verde.
