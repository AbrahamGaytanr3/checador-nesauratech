## Reporte etapa 11 — Comisiones y personal en campo (primera entrega)

Spec: `prompts/12_comisiones_personal_campo.md`. Rama: `etapa-11-comisiones`. Reglas A, B y C confirmadas por el dueño el 12-dic-2026.

### Hecho y verificado
- **Base de datos** (`supabase/migrations/20261212110000_commissions.sql`, aplicada **solo en `checador-dev`**; `list_migrations` la muestra como `20261212110938`): tabla `commissions` (sin traslapes activos, RLS solo lectura, auditoría), `attendance_events.commission_id`, `fn_create_commission`, `fn_cancel_commission`, `fn_register_attendance` y `fn_my_attendance_state` con la rama de comisión. Verificado en dev: RLS activa, `authenticated` solo `SELECT`, `anon` sin permisos, `EXECUTE` de las dos funciones nuevas solo para `authenticated`, la interna sin `EXECUTE` para la API.
- **Pruebas SQL** (`supabase/tests/13_commissions_tests.sql`, casos 48a–48k, más la matriz de permisos de la prueba 03): permisos y alcance (colaborador, supervisor dentro y fuera de alcance, otra empresa), validaciones, traslape, sin comisión nada cambia, registro contra el destino sin QR y con la zona horaria de la comisión, en casa se rechaza con comisión vigente, descanso y salida contra el destino, idempotencia, colaborador de sucursal sin geocerca, RLS, cancelación (motivo, alcance, registros conservados, vuelve el comportamiento normal) y auditoría. Corridas con `scripts/test-db.sh` en PostgreSQL 16 local.
- **Pantallas**: `/comisiones` (lista con filtro, crear con destino, punto/«usar mi ubicación», radio, zona horaria y fechas, cancelar con motivo, «Compartir por WhatsApp» con enlace `wa.me`) y tarjeta de comisión en `/inicio`. Los errores del servidor se muestran con mensajes en español.
- **Pruebas unitarias** (`tests/unit/commissions.test.ts`): validación, mensajes de error, fases y respuestas del servidor con comisión.

### Resultado de comandos
lint: ✅  typecheck: ✅  test: 291/291  test:db: todas las pruebas pasan (69 avisos «OK», casos 1–48)  build: ✅ (`/comisiones` incluida)  e2e (navegación): 110 pasan, 1 omitida  security:secrets: ✅

### PENDIENTE / simulado
- **Producción (actualizado el 15-dic-2026)**: las 5 migraciones de la etapa están aplicadas en `checador-prod` con aprobación del dueño y la rama se une a `main`; verificación en `docs/PENDIENTES.md` (sección 14). Las menciones «sin aplicar en producción» más abajo son históricas.
- **Reportes y Excel (14-dic-2026)**: hecho en el repo y probado en PostgreSQL local (migración `20261214120000_commission_in_reports.sql`, pruebas SQL 49a–49f, `tests/unit/reports.test.ts`), **aplicada en `checador-dev` el 14-dic-2026** (queda como `20261215025000 commission_in_reports`; verificado: 23 y 17 columnas, `anon` sin `EXECUTE`, `authenticated` con `EXECUTE`, ambas funciones siguen sin `SECURITY DEFINER`, y respondieron sin error con los datos de dev, que no tienen comisiones; asesor de seguridad sin avisos nuevos). **NO está aplicada en `checador-prod`**: se aplicará, junto con la de comisiones, cuando el dueño valide dev y la pantalla/Excel no se probaron con una sesión real. La marca sale de la **entrada** de la jornada: una jornada que empieza en la sucursal y termina en comisión no se marca. Los retardos de una jornada en comisión se calculan contra el horario del colaborador en la zona horaria de la comisión.
- **Sin sesión real**: la pantalla `/comisiones`, el botón de WhatsApp y la tarjeta de Inicio no se recorrieron con un usuario real; solo se verificaron con compilación, pruebas unitarias y SQL (este entorno no inicia sesión contra Supabase).
- **Segunda entrega** (sin empezar): recorrido, puntos de control, modo viaje, registro diferido sin conexión, WhatsApp Business API.
- Una comisión que empieza «mañana» no cambia nada hoy; el cambio de zona horaria al cruzar de día se calcula con la fecha local de la zona de la comisión.

### Riesgos o decisiones que requieren aprobación
- `fn_register_attendance` es la función más delicada: se re-creó con el mismo cuerpo más la rama de comisión. Revisar el diff antes de aplicarla en producción.
- Con una comisión vigente el colaborador **no puede registrar en su sucursal** (regla C): si vuelve antes, la gestión debe cancelar la comisión.
- La ubicación del destino se escribe a mano o con «usar mi ubicación actual»; no hay selector en mapa (igual que la geocerca).

### Cómo probarlo manualmente
1. Como admin o supervisor, abre «Comisiones» y crea una para un colaborador (destino, radio, fechas desde hoy).
2. Como ese colaborador, abre Inicio: debe verse la tarjeta de la comisión; registra la entrada estando dentro del radio y comprueba que desde su sucursal se rechaza con el mensaje del servidor.
3. En «Comisiones» debe aparecer «Llegada registrada»; prueba «Compartir por WhatsApp» y luego «Cancelar» con motivo.
4. El colaborador vuelve a registrar en su sucursal y la tarjeta desaparece.

## Editar comisión en curso (15-dic-2026) — parte 1: fechas

Pedido tras la prueba del dueño en dev. **Hecho en repo:** migración `20261215080000_commission_edit_dates.sql` (`fn_update_commission_dates`, columnas `edited_by`, `edited_at`, `edit_reason`), pruebas SQL `supabase/tests/15_commission_edit_tests.sql` (casos 50a–50g), botón «Editar fechas» en Comisiones para admin y supervisor con alcance, y guías actualizadas.
El turno especial por comisión se resolvió el 15-dic-2026 (ver la sección siguiente). La migración está **aplicada en `checador-dev`** el 15-dic-2026 (`20261215075756 commission_edit_dates`; verificado: `anon` sin EXECUTE, `authenticated` con EXECUTE, 3 columnas nuevas) y **sin aplicar en producción**.


## Buscar el destino de la comisión (15-dic-2026)

- Formulario «Nueva comisión»: caja «Buscar el destino» con botón **Buscar**. Acepta dirección o lugar (búsqueda en OpenStreetMap/Nominatim, solo México), enlace largo de Google Maps u OpenStreetMap, o coordenadas. Al elegir un resultado se llenan latitud y longitud y se sugiere el nombre si estaba vacío (nunca pisa el que ya escribió la persona).
- Servidor: `POST /api/geocode` (`src/lib/geocode/handler.ts`). Exige sesión y rol admin/supervisor, valida la consulta con Zod, identifica la aplicación ante Nominatim (User-Agent con contacto), limita a 20 búsquedas/min por usuario y 1/s global por instancia, guarda caché 10 min en memoria. El navegador no llama a OpenStreetMap: la CSP no cambia.
- Sin migraciones ni cambios de base de datos. Sin dependencias nuevas.
- Verificado: pruebas unitarias del lector de coordenadas, del manejador (roles, límites, caché, errores) y del formulario. **PENDIENTE:** no se pudo probar contra el servicio real de Nominatim desde el entorno de desarrollo (red restringida); validar en la vista previa de Dev con una dirección real. El formato de respuesta usado (`jsonv2`: `lat`, `lon`, `display_name`) es el documentado por Nominatim.
- Nota legal: la dirección que escribe el admin viaja a OpenStreetMap vía nuestro servidor; falta decidir si se agrega a la lista de proveedores del Aviso de privacidad (ver `docs/PENDIENTES.md`).


## Turno especial de la comisión (15-dic-2026) — opción A

- Decisión del dueño: **opción A**. El turno especial es un horario normal (`schedules.is_special = true`, oculto en Horarios) asignado al colaborador solo durante las fechas de la comisión vía `employee_schedules`; reportes, incidencias y ausencias lo leen sin cambios. Los días de trabajo los elige quien lo configura (resuelve la duda de los fines de semana).
- Migración `20261215090000_commission_shift.sql`: columnas `schedules.is_special` y `commissions.shift` (jsonb con lo necesario para restaurar), funciones `fn_set_commission_shift` y `fn_clear_commission_shift`, y reemplazo de `fn_cancel_commission` y `fn_update_commission_dates` (cancelar quita el turno; editar fechas lo reaplica). Los auxiliares `app_commission_shift_*` son internos (sin EXECUTE para clientes).
- Funcionamiento: al aplicar, las asignaciones del colaborador que se traslapan con la comisión se **recortan** (antes · especial · después) y se guarda una copia para **restaurarlas** al quitar el turno, cancelar la comisión o cambiar fechas. En una comisión ya en curso rige desde hoy (los días pasados conservan su horario).
- Pantalla: casilla en «Nueva comisión» y botones «Turno especial / Cambiar turno / Quitar turno» en Comisiones; el turno se ve bajo el destino. Si el turno falla al crear la comisión, la comisión se conserva y se avisa para reintentar desde la lista.
- Verificado: pruebas SQL 51a–51n (`supabase/tests/16_commission_shift_tests.sql`), pruebas unitarias de validación y de interfaz. **Aplicada en `checador-dev`; sin aplicar en producción** (requiere aprobación).
- Límites conocidos: (1) si el administrador cambia a mano las asignaciones del colaborador durante la comisión, al restaurar puede haber conflicto y se muestra un aviso para revisarlas en su ficha; (2) al cancelar o quitar un turno de una comisión ya empezada, los días pasados de la comisión se calculan de nuevo con el horario original; (3) si el horario actual del colaborador está desactivado, no se puede poner el turno hasta reactivarlo o asignar otro.

### Búsqueda de dirección más tolerante (15-dic-2026)
- Problema reportado: pegar la dirección «como sale en Maps» no encontraba nada. Causa probable: Nominatim es estricto con direcciones mexicanas (colonia, código postal, abreviaturas) y el mapa libre no siempre tiene el número de casa.
- Cambio: el servidor prueba variantes de la dirección de lo más exacto a lo más general (original → normalizada → calle+ciudad+estado → calle sin número → zona) y devuelve `approximate`/`level`; la pantalla avisa cuando el punto es aproximado y sugiere pegar coordenadas o enlace. Las llamadas a Nominatim se encolan (1 por segundo por instancia).
- Enlaces cortos de Google Maps (`maps.app.goo.gl`): el servidor sigue la redirección (solo hosts de Google, máx. 4 saltos, sin descargar la página) y lee el punto exacto.
- **PENDIENTE de validar con una dirección real en Dev**: este entorno no puede llegar a OpenStreetMap ni a Google, así que la lógica se probó con respuestas simuladas.

## Pantallas QR vinculadas (15-dic-2026) — opción B

- Decisión del dueño: **opción B** (tableta vinculada, sin sesión de supervisor en la tableta). Migración `20261215100000_qr_displays.sql`: tabla `qr_displays`, columna `qr_tokens.display_id` y funciones `fn_create_qr_display`, `fn_pair_qr_display` y `fn_display_issue_qr` (estas dos ejecutables por `anon`, a propósito), `fn_revoke_qr_display`. Detalle en `docs/BASE_DE_DATOS.md`.
- App: `/pantalla-qr` (sin menú ni enlaces; pide el código la primera vez y después arranca sola, con reloj de la sucursal, cuenta regresiva, aviso de «sin conexión» y pantalla encendida), rutas `/api/qr/display/{pair,issue}` y `/api/qr/displays{,/revoke}`, y en `/qr` la lista «Pantallas vinculadas» con **Vincular una pantalla** (muestra el código una vez) y **Revocar**.
- Seguridad: credencial en cookie httpOnly (nunca llega al JavaScript); solo se guardan hashes; todos los fallos del canje responden igual; límite de intentos por IP; revocar invalida también los QR vigentes que emitió la pantalla; auditoría sin secretos. El almacenamiento es técnico y necesario, así que el aviso de privacidad (sección 11) lo cubre sin cambios.
- Verificado: pruebas SQL 52a–52m (y toda la suite SQL, incluida la matriz de permisos con la tabla nueva), 16 pruebas unitarias nuevas (manejadores, estado, pantalla de la tableta y gestor), lint, tipos y `npm run build`. **Aplicada en `checador-dev`; sin aplicar en producción.**
- **Tableta real:** el dueño la probó el 15-dic-2026 y todo funcionó (vincular, pantalla completa, sin internet, revocar); no se anotó modelo ni navegador. El límite de intentos vive en la memoria de cada instancia (no es global).
