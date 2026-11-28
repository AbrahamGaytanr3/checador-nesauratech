# Etapa 5B — Checador con QR dinámico y modo GPS + QR

Requisito: etapa 5A aprobada.

## Objetivo
Registrar asistencia escaneando un QR dinámico de la sucursal; soportar el modo combinado GPS + QR (RF-06, RF-08; Doc 03 §4–5).

## Tareas
1. **Pantalla QR de sucursal** (`/qr`, solo admin/supervisor con alcance): selector de sucursal, QR grande a pantalla completa, contador regresivo, regeneración automática cada `NEXT_PUBLIC_QR_REFRESH_SECONDS` llamando `fn_issue_qr` (vía Route Handler), botón “Revocar código actual” (`fn_revoke_qr`), modo kiosco (oculta navegación, evita que la pantalla se apague con Wake Lock API si está disponible). Generar la imagen con la librería `qrcode`. El contenido del QR es solo el token.
2. Indicaciones para instalar esta pantalla en una tableta/PC de recepción (texto en la propia página).
3. **Lector QR del colaborador**: componente con cámara trasera (`@zxing/browser` o `html5-qrcode`; justifica la elección), guía visual de encuadre, manejo de permiso denegado y de dispositivos sin cámara, linterna si el dispositivo lo permite. Al leer: detener cámara y enviar al mismo `POST /api/attendance` con `p_qr_token`.
4. **Modo GPS + QR**: el inicio del colaborador guía en dos pasos (1. ubicación ✔, 2. escanear QR ✔) y envía ambos en **una sola** solicitud. Si cualquiera falla, no se crea evento (la BD ya lo garantiza; la UI debe explicarlo).
5. El método mostrado y el flujo dependen de `fn_my_attendance_state().method` (sucursal → empresa).
6. Configuración (`/configuracion`): método de la empresa, vigencia del QR (15–3600 s), precisión máxima GPS (5–1000 m), tolerancia de geocerca (0–500 m), con explicación de cada parámetro.

## Pruebas obligatorias
- Integración: QR válido, vencido, revocado, de otra sucursal, de otra empresa, inexistente; GPS+QR con uno de los dos fallando → sin evento.
- E2E: el admin abre `/qr`, se toma el token desde la página de prueba (o desde la respuesta del handler en el test) y el colaborador lo envía; se valida aceptación. Para el lector con cámara usa una prueba de componente con un decodificador simulado **solo en la prueba**, y documenta que la lectura real con cámara se verifica manualmente.
- Prueba manual documentada en dos celulares reales (Android y iPhone): escanear el QR de la pantalla y registrar. Anota modelos y navegadores.

## Criterios de aceptación
Flujos QR y GPS+QR funcionando con pruebas positivas y negativas (criterio de salida de la Fase 3 del Doc 06).

## Entrega
Reporte de etapa. Marca como PENDIENTE cualquier verificación en dispositivo real que no se haya hecho.
