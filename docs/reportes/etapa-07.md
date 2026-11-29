## Reporte etapa 07 — Checador QR (etapa 5B)

Prompt: `prompts/07_checador_qr.md`. Fecha: 29 de noviembre de 2026. Sin cambios de esquema (se usan `fn_issue_qr`, `fn_revoke_qr` y `fn_register_attendance` de la migración base).

### Hecho y verificado

- **Pantalla `/qr`** (admin y supervisor con alcance): selector de sucursal (solo las activas dentro de su alcance), QR grande generado con `qrcode` cuyo contenido es **solo el token**. Tiene cuenta regresiva con la hora del servidor y se renueva sola cada `NEXT_PUBLIC_QR_REFRESH_SECONDS`, antes de que venza. Botones «Generar código nuevo», «Revocar código actual» (revoca y emite otro) y «Modo pantalla completa» (fullscreen + Wake Lock, que se vuelve a pedir al regresar a la pestaña).
  - Route handlers: `POST /api/qr/issue` y `POST /api/qr/revoke` (`src/lib/qr/handler.ts`). Validan Origin y cuerpo con Zod, exigen sesión y traducen el 42501 de la base a 403. Respuestas `no-store`. → `tests/unit/qr.test.tsx` y `tests/e2e/qr.spec.ts` (401/400/403 sin sesión).
  - La pantalla incluye la tarjeta «Cómo instalar esta pantalla en recepción».
- **Lector QR del colaborador** (`QrScanner`, con `@zxing/browser`):
  - Usa la cámara trasera, muestra una guía de encuadre y ofrece linterna si el dispositivo la tiene.
  - Tiene mensajes para permiso negado (con indicaciones de Android e iPhone), equipo sin cámara y navegador sin soporte.
  - Ignora códigos que no son del checador. Al leer un token válido apaga la cámara y lo envía.
  → pruebas de componente con decodificador simulado (solo en pruebas).
- **Decodificación real verificada** con Chrome y cámara simulada: un video y4m de un QR, generado con ffmpeg, se usó como cámara. zxing lo leyó y el panel envió **una sola petición** con coordenadas y token:
  `{"eventType":"check_in","idempotencyKey":"4aa3b578-…","latitude":21.0191,"longitude":-101.2574,"accuracyM":9,"qrToken":"abab…"}`. No hubo desbordamiento horizontal (412 = 412 px).
- **Flujo según `fn_my_attendance_state().method`**:
  - `gps`: igual que en la 5A.
  - `qr`: abre el lector.
  - `gps_qr`: muestra dos pasos guiados («1. Ubicación verificada ✔», «2. Escanea el QR») y manda **una sola** petición.
  - Si el GPS falla, no se abre la cámara ni se envía nada.
  - «Reintentar» tras un error de red reenvía exactamente la misma petición (misma llave de idempotencia y mismo token, sin reabrir la cámara).
  → `tests/unit/qr.test.tsx`.
- **`/configuracion` → reglas de registro**: método de la empresa, vigencia del QR (15–3600 s), precisión GPS máxima (5–1000 m) y tolerancia de geocerca (0–500 m), cada uno con su explicación. Se validan con Zod (`registrationRulesSchema`), se guardan con `saveRulesAction` y las limita la RLS de admin.
- **Integración en la base real** (`checador-dev`, todo dentro de una transacción revertida):

  | Caso | Resultado |
  |---|---|
  | QR válido | `accepted`, método `qr` |
  | Sin QR | `qr_required` |
  | Inexistente | `qr_not_found` |
  | Vencido | `qr_expired` |
  | Revocado | `qr_revoked` |
  | De otra sucursal | `qr_other_branch` |
  | De otra empresa | `qr_other_branch` (no revela que existe) |
  | GPS + QR: QR bien y GPS fuera | `outside_geofence` |
  | GPS + QR: GPS bien y QR revocado | `qr_revoked` |
  | GPS + QR: sin QR / sin GPS | `qr_required` / `gps_required` |
  | GPS + QR: ambos bien | `accepted`, método `gps_qr` |
  | Eventos creados tras rechazos | **0** |
  | Admin de otra empresa emite/revoca / colaborador emite | 42501 |

- Capturas: `img/etapa-07-qr-pantalla.png` (pantalla `/qr` en celular) y `img/etapa-07-gps-qr-confirmado.png` (confirmación tras GPS + QR).

### Resultado de comandos

lint: ✅  typecheck: ✅  test: 201/201  test:db: 24/24  e2e: 119 pasan, 19 omitidas (requieren sesión real)  build: ✅

### PENDIENTE / simulado

- **Prueba manual en dos celulares reales (Android + iPhone): NO HECHA.** Faltan modelo y navegador de cada uno. La lectura con cámara real solo se verificó con la cámara simulada de Chrome.
- **E2E con sesión real** (`tests/e2e/qr.spec.ts`: admin abre `/qr`, se toma el token de la respuesta de `/api/qr/issue`, el colaborador lo envía y luego se revoca → `qr_revoked`): escrita y **omitida**. Requiere `E2E_QR_FLOW=1`, `E2E_ADMIN_*`, `E2E_COLLABORATOR_*` y una sucursal con método QR.
- Las pruebas de componente usan un decodificador simulado. Es intencional y queda solo en pruebas.
- La captura de confirmación usa respuestas simuladas de `/api/attendance`. Por eso la insignia de estado sigue en «Sin jornada abierta»; en la app real, `refresh()` la actualiza con el servidor.

### Riesgos o decisiones que requieren aprobación

- **Dependencias nuevas** (aprobadas): `qrcode` (+ `@types/qrcode`), `@zxing/browser` y `@zxing/library`. Se eligió zxing porque funciona en Safari de iPhone y sigue mantenido. `html5-qrcode` está sin mantenimiento.
- **Un mismo QR sirve para varios movimientos mientras no vence.** Es el diseño actual de `fn_register_attendance`: el QR prueba presencia, no es de un solo uso. Con 60 s de vigencia, compartir una foto del QR es poco probable pero posible; si hace falta más, se combina con GPS + QR.
- **Linterna y Wake Lock dependen del navegador.** iPhone no expone la linterna a la web; en ese caso el botón simplemente no aparece.
- **El límite de intentos sigue en memoria por instancia** (6/min en el checador). Se revisa en la etapa 7.

### Cómo probarlo manualmente

1. Como admin, en `/configuracion` cambia el método a «QR» o «GPS + QR» (o hazlo solo en una sucursal desde `/sucursales/[id]`) y guarda.
2. En una tablet o PC abre `/qr`, elige la sucursal y pulsa «Modo pantalla completa». Comprueba que el código cambia solo antes de llegar a 0.
3. En el celular del colaborador abre `/inicio`, pulsa «Registrar entrada», permite la cámara y apunta al QR. Debe confirmar con la hora del servidor.
4. Pulsa «Revocar código actual» en la tablet. Intenta registrar con una foto del código anterior: debe responder «revocado».
5. Repite el paso 3 en un Android y en un iPhone, y anota aquí modelo y navegador:
   - Android: _pendiente_
   - iPhone: _pendiente_
