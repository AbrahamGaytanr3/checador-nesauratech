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
- **Producción**: la migración no está en `checador-prod` y la rama no se ha unido a `main` (necesitan aprobación del dueño).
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
**PENDIENTE:** el turno especial por comisión (decidido por el dueño, pero toca los horarios que usan reportes e incidencias: falta definir el diseño con él). La migración está **aplicada en `checador-dev`** el 15-dic-2026 (`20261215075756 commission_edit_dates`; verificado: `anon` sin EXECUTE, `authenticated` con EXECUTE, 3 columnas nuevas) y **sin aplicar en producción**.


## Buscar el destino de la comisión (15-dic-2026)

- Formulario «Nueva comisión»: caja «Buscar el destino» con botón **Buscar**. Acepta dirección o lugar (búsqueda en OpenStreetMap/Nominatim, solo México), enlace largo de Google Maps u OpenStreetMap, o coordenadas. Al elegir un resultado se llenan latitud y longitud y se sugiere el nombre si estaba vacío (nunca pisa el que ya escribió la persona).
- Servidor: `POST /api/geocode` (`src/lib/geocode/handler.ts`). Exige sesión y rol admin/supervisor, valida la consulta con Zod, identifica la aplicación ante Nominatim (User-Agent con contacto), limita a 20 búsquedas/min por usuario y 1/s global por instancia, guarda caché 10 min en memoria. El navegador no llama a OpenStreetMap: la CSP no cambia.
- Sin migraciones ni cambios de base de datos. Sin dependencias nuevas.
- Verificado: pruebas unitarias del lector de coordenadas, del manejador (roles, límites, caché, errores) y del formulario. **PENDIENTE:** no se pudo probar contra el servicio real de Nominatim desde el entorno de desarrollo (red restringida); validar en la vista previa de Dev con una dirección real. El formato de respuesta usado (`jsonv2`: `lat`, `lon`, `display_name`) es el documentado por Nominatim.
- Nota legal: la dirección que escribe el admin viaja a OpenStreetMap vía nuestro servidor; falta decidir si se agrega a la lista de proveedores del Aviso de privacidad (ver `docs/PENDIENTES.md`).
