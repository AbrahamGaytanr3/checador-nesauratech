# Reporte de seguridad y funcionamiento — Etapa 7

Fecha: 2 de diciembre de 2026. Alcance: código en `main` + base `checador-dev` (Supabase) + despliegue en Vercel.
Todo lo marcado ✅ se ejecutó; lo marcado ⚠️ **no se pudo verificar en este entorno** y está en PENDIENTE.

## Resumen

| Punto del prompt | Resultado | Evidencia |
|---|---|---|
| 1. Matriz de acceso | ✅ 0 accesos cruzados | `supabase/tests/08_access_matrix_tests.sql` (caso 37a–d) |
| 2. Revisión de secretos | ✅ ninguno en repo, historial ni bundle | `npm run security:secrets` |
| 3. Encabezados de seguridad | ✅ | `next.config.ts`; `tests/e2e/seguridad.spec.ts` |
| 4. `npm audit --omit=dev` | ⚠️ 1 alta (`unzipper`) y 6 moderadas, todas justificadas por no usarse (15-dic-2026) | ver §4 |
| 5. Entradas malformadas | ✅ 400/401/403, nunca 5xx ni detalles | `tests/e2e/seguridad.spec.ts` (30 casos × 3 perfiles) |
| 6. Carga del registro | ✅ a nivel base de datos; ⚠️ HTTP pendiente | `npm run test:load-db`; ver §6 |
| 7. Compatibilidad | ⚠️ solo emulación; dispositivos reales pendientes | ver §7 |

**Defectos críticos abiertos: 0.** Riesgos aceptados o pendientes: §8.

## 1. Matriz de acceso

Caso 37 recorre **dinámicamente todas las tablas de `public`** (si se agrega una tabla, queda cubierta sin editar la prueba) con cuatro roles: admin P, supervisor P1, colaborador P1 y admin Q (otra empresa).

- 37a: 56 combinaciones rol × tabla. Para cada una: lectura de filas de la otra empresa, `UPDATE` y `DELETE` sobre ellas → 0 filas o permiso denegado. **0 accesos cruzados.** La prueba verifica antes que ambas empresas tengan datos (no es vacía).
- 37b: el supervisor de P1 no ve personal, eventos ni incidencias de P2, no puede corregir asistencia ni emitir QR de P2 y su reporte de P2 sale vacío.
- 37c: el colaborador solo ve su ficha y sus eventos; no ve QR ni bitácora; no puede insertar eventos ni subirse a admin.
- 37d: `anon` no lee ninguna tabla.
- **Prueba de mutación**: al desactivar RLS en `incidents` la matriz falla con «ACCESO CRUZADO» (4 hallazgos). Es decir, detecta fallas reales.
- Complementan: casos 01–36 (aislamiento por empresa, alcance de supervisor, reportes por RLS: casos 36a–c).

Limitación: se ejecuta contra PostgreSQL local con las mismas migraciones (el entorno no llega a `supabase.co`). Las migraciones del repo y de `checador-dev` coinciden (8 versiones, verificado con `list_migrations`).

## 2. Secretos

`npm run security:secrets` (requiere `npm run build`):
- ✅ `git grep` sin claves (`sb_secret_…`, JWT, llaves privadas) en archivos versionados.
- ✅ Historial completo de git sin claves con forma real (la clave que se pegó en el chat nunca llegó al repositorio; además fue rotada).
- ✅ `.env.local` no versionado.
- ✅ `.next/static` (45 archivos) sin `SUPABASE_SERVICE_ROLE_KEY` ni claves `sb_secret_`. Nota: la cadena `sb_secret_` aparece sola en el código de `supabase-js` (comprueba el prefijo de la clave), por eso el escaneo busca la forma real (prefijo + 20 caracteres).
- ✅ Vercel: `SUPABASE_SERVICE_ROLE_KEY` solo en Production y marcada como sensible; `server-only` en `src/lib/supabase/admin.ts`.

## 3. Encabezados de seguridad

Aplicados a todas las rutas (`next.config.ts`) y probados en `/login`, `/inicio`, `/reportes` y el manifiesto:

| Encabezado | Valor |
|---|---|
| Content-Security-Policy (solo producción) | `default-src 'self'`; `script-src 'self' 'unsafe-inline'`; `style-src 'self' 'unsafe-inline'`; `img-src 'self' data: blob:`; `connect-src 'self' https://*.supabase.co wss://*.supabase.co`; `media-src 'self' blob:`; `worker-src 'self' blob:`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`; `frame-ancestors 'none'`; `upgrade-insecure-requests` |
| X-Frame-Options | `DENY` |
| X-Content-Type-Options | `nosniff` |
| Referrer-Policy | `strict-origin-when-cross-origin` |
| Permissions-Policy | `geolocation=(self), camera=(self), microphone=()` |
| Strict-Transport-Security | `max-age=63072000; includeSubDomains` |

Riesgo aceptado: `script-src` incluye `'unsafe-inline'` porque Next.js hidrata con scripts en línea y no se usan nonces por petición. Mitigan `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'` y que la app no inserta HTML de usuarios. Mejora futura: CSP con nonces (obliga a render dinámico en todo).
⚠️ No se probó en un navegador real que la cámara del lector QR funcione bajo esta CSP (la prueba E2E de QR usa cámara simulada de Chrome y pasó con la CSP activa en el servidor de producción local).

## 4. Dependencias

`npm audit --omit=dev` (revisado el 15-dic-2026): 0 críticas, **2 altas** (`exceljs` y `unzipper`, un solo hallazgo en cadena) y **6 moderadas**, todas arrastradas por `exceljs` 4.4.0 (la última versión publicada). **Alta, aceptada y justificada:** `unzipper` ≤ 0.12.4, «Zip Slip» (GHSA-2756-j7rr-9464, escritura de archivos al **abrir** un `.zip` malicioso). `exceljs` solo usa `unzipper` para **leer** archivos `.xlsx`; la app solo **genera** libros en memoria (`src/lib/reports/workbook.ts`) y nunca abre un `.zip` ni un `.xlsx` de terceros, por lo que esa ruta de código no se ejecuta. **Se intentó corregirla** forzando `unzipper@^0.12.5` con `overrides`, pero esa versión pide `@aws-sdk/client-s3` y **rompe el build de Next.js** (la CI lo detectó: «Module not found»); se revirtió y no llegó a `main`. Alternativas por evaluar (no aplicadas): declarar `exceljs` en `serverExternalPackages` de `next.config.ts` o esperar una versión nueva de `exceljs`. **Moderadas aceptadas:** `uuid < 11.1.1` (GHSA-w5hq-g745-h8pq: solo falla al pasar un búfer `buf` a v3/v5/v6; `exceljs` solo llama `uuid.v4()` sin búfer) y la cadena `glob`/`archiver`/`archiver-utils`/`zip-stream`/`rimraf` (GHSA-c6wh-w8c3-cv3g: un patrón `ignore` absoluto se omite si la ruta contiene llaves; la app no pasa patrones ni rutas de usuario a `glob`). La corrección que propone `npm audit fix --force` degrada `exceljs` a la 1.7.0, por lo que no se aplica.

## 5. Entradas malformadas

`tests/e2e/seguridad.spec.ts`, contra `POST /api/attendance`, `/api/qr/issue`, `/api/qr/revoke`, `/api/admin/invitations` y `GET /api/reportes/export`:
- JSON roto → **400** con `{ok:false, code:"invalid_request"}`.
- Arreglo, `null`, tipos incorrectos y campos de 100 000 caracteres → 400/401/403, nunca 5xx.
- Origen externo → 403.
- Exportación sin sesión → 401; parámetros inválidos (`formato=exe`, SQL en `sucursal`) → 400/401.
- Ninguna respuesta contiene pila de errores, `supabase.co`, `SQLSTATE`, rutas de archivos ni `service_role`.
La exportación usa un esquema estricto (valor inválido o parámetro desconocido = 400) y errores internos devuelven un mensaje genérico (detalle solo en el log del servidor).
⚠️ Con sesión real, las validaciones Zod de cada handler están cubiertas por pruebas unitarias (`attendance-schemas`, `invitations`, `qr`), no por E2E.

## 6. Prueba de carga del registro

`npm run test:load-db` (PostgreSQL local, `pgbench`): **50 conexiones simultáneas, 50 colaboradores distintos, 20 s**. Cada cliente repite el ciclo entrada → inicio de descanso → fin de descanso → salida, y **cada movimiento se reenvía con la misma llave de idempotencia** (simula doble clic/reintento). Se ejecuta con `authenticated` + RLS, mediante `fn_register_attendance`.

| Métrica | Resultado |
|---|---|
| Ciclos completos (8 llamadas cada uno) | 11 390 |
| Eventos aceptados | 45 560 (= 11 390 × 4, uno por movimiento) |
| Rechazos / errores | 0 |
| Duplicados por (colaborador, llave de idempotencia) | **0** |
| Secuencias inválidas (dos entradas seguidas, salida sin entrada…) | **0** |
| Latencia por ciclo de 8 llamadas | p50 84 ms · p95 126 ms · p99 152 ms · máx 347 ms |
| Latencia promedio de `fn_register_attendance` por sentencia | ≈ 1.6–2.3 ms (más ≈ 11 ms de BEGIN/COMMIT por llamada) |

⚠️ **Lo que NO mide**: la capa HTTP (Next.js en Vercel), la red hacia Supabase ni la latencia desde un celular. Este entorno no llega a `supabase.co` y `autocannon`/k6 no se aprobaron como dependencias. Meta del plan (p95 < 3 s de punta a punta): **sin medir**; se cierra con la E2E de checador desde un celular o con k6 contra `checador-dev`/preproducción.

## 7. Compatibilidad

| Entorno | Estado |
|---|---|
| Chrome escritorio (Chromium 1280×720) | ✅ Playwright: 218 pasan en total (3 perfiles), 22 omitidas por requerir sesión real |
| Chrome Android | ⚠️ solo emulación Pixel 7 en Chromium; dispositivo real **pendiente** |
| Safari iOS | ⚠️ solo emulación iPhone 14 con **Chromium** (no es WebKit); dispositivo real **pendiente** (cámara QR, geolocalización, instalación PWA, Wake Lock) |
| Edge escritorio | ⚠️ no probado (mismo motor que Chrome; verificación manual pendiente) |

## 8. Hallazgos y riesgos abiertos

| # | Hallazgo | Severidad | Estado |
|---|---|---|---|
| 1 | Límite de intentos en memoria por instancia de Vercel (no global) | Media | Abierto: usar almacén compartido o firewall de Vercel antes del lanzamiento |
| 2 | Protección contra contraseñas filtradas desactivada (asesor de Supabase) | Media | Abierto: activar en Auth → Passwords (puede requerir plan Pro) |
| 3 | `script-src 'unsafe-inline'` | Baja | Aceptado (ver §3) |
| 4 | Funciones `SECURITY DEFINER` ejecutables por `authenticated` (16 avisos) | Informativa | Intencional: son la API (`fn_*`) y las usan las políticas (`app_*`); validan rol y empresa dentro. Cubierto por casos 11–13, 19–24, 30, 36–37 |
| 5 | Avisos de rendimiento: `auth_rls_initplan` (4), políticas permisivas múltiples (6), FKs sin índice (20, INFO) | Baja | Abierto: sin impacto con el volumen de PYMES; revisar antes de crecer |
| 6 | `unzipper` (alta) y 6 moderadas vía `exceljs`, sin ruta de código usada por la app | Baja | Justificadas (§4); override probado y revertido |
| 7 | Sin pruebas con sesión real contra Supabase (necesitan cuentas de prueba) | Media | Abierto (PENDIENTES §2) |
| 8 | Nombres de sucursales visibles para toda la empresa | Informativa | Por diseño, confirmar |
