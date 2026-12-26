# Registro de jornada: paso a producción

Rama `jornada-dev` → `main`. Base: `checador-prod`. Estado: **aplicado y publicado el 26-dic-2026** (migraciones 001–010, PR #7). Verificado: 79 funciones, columnas y políticas idénticas al ensayo local, datos previos intactos. En la base, 009 y 010 se aplicaron editando la definición vigente de las funciones largas; el resultado es el mismo que el de estos archivos. **Pendiente:** aplicar 009, 010 y `schedule_assignments_by_day` en `checador-dev`.

## Orden (no cambiarlo)

1. **Inventario:** `scripts/prod/01_inventario.sql`; guardar el resultado. Confirmar con `list_migrations` que la última aplicada es `schedule_assignments_by_day` (estaba en la base desde el 15-dic sin estar en `main`; ya se integró a esta rama). Si ya aparece alguna `jornada_*`, detenerse.
2. **Respaldo:** `scripts/prod/02_respaldo.sql` (copia dentro de la base, en un esquema privado) y exportar las tablas a archivo. Si alguno falla, **no se migra**.
3. **Migrar**, una por una y en orden: `20261222120001` a `20261222120009` y `20261226120010`. Si una falla, detenerse: cada una es transaccional.
4. **Verificar:** `scripts/prod/03_verificacion.sql` (todo OK), repetir el inventario (mismos conteos y huella) y revisar los avisos de seguridad de Supabase.
5. **Publicar:** unir el PR a `main` con la CI en verde. Vercel despliega solo.
6. **Prueba de humo:** `/api/health`, `/privacidad` (versión 1.3), entrar como administrador y descargar un PDF.

La app que hoy está en producción funciona con la base ya migrada (probado), así que entre los pasos 3 y 5 no hay corte.

## Si algo sale mal

- **La app falla:** «Instant Rollback» en Vercel al despliegue anterior. La base se queda migrada.
- **Una función falla:** su versión anterior está en `respaldo_pre_jornada._funciones`.
- **Nunca** borrar columnas ni registros de asistencia para «regresar».
- Pasadas unas semanas sin problemas, borrar el esquema `respaldo_pre_jornada`: contiene datos personales.

## Hallazgos de la revisión de seguridad (26-dic-2026)

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | Un colaborador podía llamar a la API con una hora hasta 72 h atrás y quedar registrado con ella | Desactivado (010) |
| 2 | Un supervisor podía corregir, aprobar o capturar su propia asistencia | Bloqueado; lo hace un administrador u otro supervisor (010) |
| 3 | Un colaborador podía escribir en la bitácora de descargas | Solo gestión y con huella válida (010) |
| 4 | Un enlace manipulado (`next` con tabulador) podía mandar a otro sitio tras iniciar sesión | Corregido en `safeNextPath` |
| 5 | Solicitudes de corrección sin tope | Máximo 20 pendientes por persona (010) |
| 6 | CURP o RFC podían viajar a Sentry dentro de un mensaje de error | Se ocultan antes del envío |
| 7 | `/solicitudes` y `/registro-alterno` no estaban en la lista de rutas protegidas del proxy (los guards y RLS sí protegían) | Agregadas |

Fallas de funcionamiento corregidas: el registro alterno salía como «Manual» en el reporte; en teletrabajo la app pedía ubicación o QR y no reconocía la confirmación; la descarga verificada mostraba «descarga fallida» en vez de lo que falta.

Riesgos aceptados que siguen abiertos: `exceljs` arrastra `unzipper` con un aviso alto que no aplica (la app nunca abre archivos comprimidos); CSP con `'unsafe-inline'`; límite de intentos por instancia; protección de contraseñas filtradas por activar en Supabase Auth.

## Cómo se probó

- SQL: todas las pruebas de `supabase/tests` en PostgreSQL local; actualización ensayada sobre una base con datos previos, sin cambios en los registros.
- Navegador: 25 pasos con administrador, supervisor, colaborador y otra empresa, sobre la app compilada y el esquema real. **La API de Supabase fue un doble local**: falta repetir el recorrido contra `checador-dev`, además de correos, invitaciones y cámara.
