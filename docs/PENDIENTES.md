# Pendientes del proyecto — Checador de Entrada Digital

Corte: 15 de diciembre de 2026. Etapas cerradas: 1, 2, 3, 4A, 4B, 5A, 5B, 6A, 6B, 7, 8 (ausencias y festivos) y **11, primera entrega (comisiones, turno especial y pantallas QR vinculadas): en producción desde el 15-dic-2026** (migraciones aplicadas en `checador-prod` y rama unida a `main`; ver sección 14). La etapa 10 (lanzamiento) sigue sin poder declararse cerrada; el avance de producción está en las secciones 12 y 13. Abiertos hoy: Sentry (decisión del 15-dic: activarlo en el plan gratuito; falta el DSN del dueño, sección 16), capturas reales de los manuales que faltan, prueba en producción con una persona real, empresa piloto, Safari/iPhone, Pro con restauración probada y segunda entrega de comisiones (recorrido; sin empezar). La lista completa para salir a clientes está en `docs/CHECKLIST_LANZAMIENTO.md`.
Se actualiza al cerrar cada etapa. Los detalles de cada punto están en `docs/reportes/etapa-NN.md`.

## 1. Acciones tuyas (configuración fuera del código)

Sin estas, la app desplegada no funciona completa aunque el código esté listo.

| # | Dónde | Qué hacer | Bloquea | Origen |
|---|---|---|---|---|
| 1 | Vercel → Environment Variables | Revisar `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `NEXT_PUBLIC_APP_URL`, y hacer **Redeploy** | Todo el sitio | Etapa 3 |
| 2 | ~~Vercel → `SUPABASE_SERVICE_ROLE_KEY`~~ | **Hecho el 1-dic-2026** (Production, marcada como sensible; la clave secreta anterior ya se eliminó en Supabase). Falta probar una invitación real | — | Etapa 4B |
| 3 | Supabase → Authentication → URL Configuration | Site URL = dominio de Vercel; Redirect URLs: `https://<dominio>/**` (incluye `/auth/callback` y `/bienvenida`) y `http://localhost:3000/**` | Confirmar correo, recuperar contraseña, aceptar invitación | Etapas 3, 4 y 4B |
| 4 | Supabase → Authentication → Emails → Templates | Pegar asunto y HTML de `supabase/templates/` (invitación, recuperar contraseña, confirmar registro) | Correos en español con la marca | Etapa 3 |
| 5 | Decidir dominio + configurar **SMTP propio** | Hoy Supabase solo envía correos a miembros del equipo del proyecto y con un límite bajo por hora | Registro de empresas externas, invitaciones y recuperación de contraseña a usuarios reales | Etapas 3, 4 y 4B |
| 6 | Supabase (temporal, solo `checador-dev`) | Mientras no haya SMTP, valorar desactivar «Confirm email» para probar con cuentas externas | Pruebas con terceros | Etapa 4 |
| 7 | Crear cuentas de prueba | Un admin y un colaborador en `checador-dev`, una sucursal GPS con geocerca y otra con método QR. Sirven para correr las E2E con sesión real (ver sección 2) | Verificación de punta a punta | Etapas 4, 4B, 5A y 5B |

## 2. Verificaciones que no se pudieron ejecutar en este entorno

El entorno de desarrollo no llega a `supabase.co` por HTTP; la base se verificó con SQL directo (conector), pero no los flujos completos navegador → Vercel → Supabase.

| Verificación | Estado | Cómo cerrarla |
|---|---|---|
| Registro de empresa → correo → confirmación → onboarding → login | Escrita (`tests/e2e/auth.spec.ts`), omitida | Correr con `E2E_ADMIN_EMAIL/PASSWORD` |
| Invitar → aceptar correo → crear contraseña → login | Cubierta por pruebas del servicio y SQL; **sin correo real** | Probar a mano con tu correo tras los puntos 2, 3 y 5 de la sección 1 |
| Checador GPS con sesión real (fuera ❌, doble clic = 1 evento, descanso, salida) | Escrita (`tests/e2e/checador.spec.ts`), omitida | Correr con `E2E_COLLABORATOR_*` y `E2E_GEOFENCE_LAT/LNG` |
| Tiempo de registro de punta a punta < 3 s | Solo medido dentro de la base (≈ 1 ms) | Medir desde el celular con la E2E anterior |
| PWA instalada en Android y iPhone reales | No hecha | Checklist en dispositivo |
| Lectura real de QR con cámara en Android y iPhone | No hecha. El decodificador real sí se probó con la cámara simulada de Chrome | Prueba manual con dos celulares; anotar modelo y navegador en `docs/reportes/etapa-07.md` |
| Flujo QR con sesión real (admin abre `/qr` → colaborador registra → revocar) | Escrita (`tests/e2e/qr.spec.ts`), omitida | Correr con `E2E_QR_FLOW=1` + cuentas de admin y colaborador |
| Correcciones con sesión real (anular + manual → historial del colaborador → auditoría) | Escrita (`tests/e2e/panel.spec.ts`), omitida | Correr con `E2E_CORRECTIONS_FLOW=1`, cuentas de prueba y `E2E_COLLABORATOR_EMPLOYEE_ID` (escribe datos: solo en `checador-dev`) |
| Pantallas de la etapa 6A con sesión real (panel, horarios, incidencias, auditoría, ficha) | Compiladas, tipadas y con lógica probada; **no revisadas visualmente con datos** | Recorrido manual (ver `docs/reportes/etapa-08.md`) |
| Linterna y pantalla siempre encendida (Wake Lock) | Dependen del navegador; iPhone no ofrece linterna desde la web | Comprobar en la tablet de recepción y en los celulares |

## 3. Funcionalidad que sigue con datos de ejemplo o deshabilitada

Cada pantalla lo indica con un aviso visible; ningún botón activo hace algo simulado.

| Pantalla | Situación | Se completa en |
|---|---|---|
| `/reportes` y exportación | ✅ Real (etapa 6B). Falta recorrido visual con datos reales de Supabase | — |
| `/perfil` del colaborador | ✅ Real desde el 8-dic-2026 (ficha, sucursal, método, horario, rol y cierre de sesión). Falta revisarlo con sesión real | — |
| `src/lib/demo-data.ts` | ✅ Eliminado | — |

## 4. Pendientes de contenido y negocio

- **Aviso de privacidad y términos**: texto provisional; requiere revisión legal (LFPDPPP, por manejo de ubicación).
- **Logotipo e íconos**: se usa el reloj con palomita (opción A, dic 2026); sigue pendiente una marca final si se contrata diseño.
- **Política de retención** de coordenadas y de intentos rechazados (`attendance_attempts`).
- **Jornadas abiertas**: se detectan cada hora con umbral de 16 h (confirmado).
- **Faltas**: se registran como incidencia «Falta (sin entrada)» al terminar el turno (decidido el 1-dic-2026). Aún no hay vacaciones, permisos ni días festivos: esos días también generan falta y se descartan a mano con nota. Definir si se agregan (etapa futura).
- **Planes y cobro**: el límite de colaboradores por plan ya se aplica al invitar; falta definir planes y precios.

## 5. Riesgos técnicos y decisiones abiertas

| Tema | Situación | Decisión pendiente |
|---|---|---|
| Límite de intentos (login, registro, checador) | Vive en memoria de cada instancia de Vercel; no es global | Sigue abierto tras la etapa 7: almacén compartido o firewall de Vercel antes del lanzamiento |
| Avisos del asesor de Supabase «SECURITY DEFINER ejecutable por authenticated» | Intencionales (son la API del checador y las usan las políticas RLS) | Revisar en etapa 7 (seguridad) |
| Nombres de sucursales visibles para toda la empresa | Por diseño de la migración base; el panel filtra por alcance | Confirmar si es aceptable |
| Mensajes de rechazo sin distancia («fuera del área autorizada») | Vienen de la base | ¿Mostrar «estás a X m»? Requiere migración nueva |
| Sin conexión no hay cola de registros | Regla del proyecto | Ninguna (confirmado) |
| Proyecto Supabase único (`checador-dev`, us-east-2) | Se usa para todo | Crear `checador-prod` antes del lanzamiento (etapa 10) |
| Safari real (iPhone) | Playwright emula iPhone con Chromium | Probar en dispositivo |
| Gráfica semanal del panel | 7 consultas a `fn_daily_attendance` por carga (y cada 60 s) | Aceptable para PYMES; si crece, función agregada por rango en etapa 7 |
| Un mismo QR sirve para varios movimientos mientras no vence | Por diseño de `fn_register_attendance` (el QR prueba presencia, no es de un solo uso) | Confirmar; con vigencia corta (60 s) el riesgo de compartir foto del QR es bajo pero existe |

## 6. Etapas restantes del plan

| Etapa | Prompt | Contenido |
|---|---|---|
| 6B + 7 | `09_reportes_exportacion.md` | ✅ Cerradas el 2-dic-2026 (`docs/reportes/etapa-09.md`, `docs/REPORTE_SEGURIDAD.md`) |
| 8 | `11_ausencias_festivos.md` | ✅ Cerrada el 2-dic-2026 (`docs/reportes/etapa-10.md`) |
| 7–8 | (dentro de 08–10) | Pruebas de seguridad y funcionamiento |
| 10 | `10_despliegue_lanzamiento.md` | Producción, dominio, SMTP, lanzamiento comercial |

## 7. Pendientes que dejó la etapa 6B + 7

- **Carga HTTP/punta a punta**: la prueba de 50 usuarios se hizo en la base (p95 de 126 ms por ciclo de 8 llamadas). Falta medir Vercel + Supabase desde un celular o con k6 (requiere aprobar la herramienta).
- **Compatibilidad en dispositivos reales** (Chrome Android, Safari iOS, Edge): solo emulada.
- **Reportes con datos reales**: la lógica cuadra con un dataset calculado a mano (casos 34–36), pero no se revisó la pantalla ni se descargó un Excel con datos de `checador-dev` (sin sesión posible desde este entorno).
- **Protección de contraseñas filtradas** de Supabase Auth: desactivada; activarla.
- **Avisos de rendimiento del asesor** (RLS initplan, políticas múltiples, FKs sin índice): revisar antes de crecer.
- **CSP con nonces** (hoy `'unsafe-inline'` en `script-src`).

## 8. Pendientes que dejó la etapa 8 (ausencias y festivos)

- **Pantallas sin revisar con sesión real**: `/ausencias`, `/festivos`, `/permisos`, el panel con días especiales y las hojas de Excel nuevas se probaron con SQL calculado a mano, pruebas unitarias y compilación; **no se recorrieron con un usuario real** ni se abrió el `.xlsx` en Excel.
- **Subida y descarga del PDF**: la validación (tamaño, firma `%PDF-`) y las políticas de storage están probadas en SQL y en unitarias, pero **no se subió un PDF real** al bucket de `checador-dev` desde la app.
- **PDFs huérfanos**: si el servidor sube el PDF y luego la función rechaza la solicitud (p. ej. traslape), el archivo queda sin ausencia (no se puede borrar: no hay política de delete). Es privado y inalcanzable desde la app; limpiar con una tarea de mantenimiento si molesta.
- **Gestión no adjunta PDF a una ausencia ya creada** (`fn_attach_absence_document` existe, sin pantalla). Hoy se adjunta al crear.
- **Faltas anteriores**: las incidencias `missing_check_in` abiertas en días que ya tengan vacación/festivo se descartan solo al aprobar/registrar la ausencia; un festivo propio agregado después **no** descarta las faltas ya generadas de ese día (se atienden desde Incidencias).
- **Calendario oficial por regla**: no incluye días de cambio de gobierno distintos al 1 de octubre cada 6 años ni festivos locales (propios de cada contrato: usar «Festivos propios»).
- **Aviso de privacidad**: el comprobante médico es dato personal sensible; incluirlo en el aviso de privacidad antes de producción.

## 9. Correos y panel (5 dic 2026)

- **Dominio y correo (8 dic 2026)**: dominio `nesauratech.com` comprado en Cloudflare. El checador vive en `https://checador.nesauratech.com` (CNAME `checador` → Vercel, DNS only). Supabase (Site URL y Redirect URLs) y `NEXT_PUBLIC_APP_URL` apuntan a ese dominio. El correo sale por **Resend** (`no-reply@nesauratech.com`, SMTP `smtp.resend.com:465`, dominio verificado); **probado: llega desde el remitente propio**. Gmail queda como respaldo y ya no se usa. `nesauratech.com` y `www` apuntan a la página de NesAura Tech en Netlify (registro A `@` y CNAME `www`, DNS only; el DNS sigue en Cloudflare, NO se cambiaron los servidores de nombres a Netlify). Validado el 8 dic 2026: `nesauratech.com` carga. Pendiente: rotar la API key de Resend antes del lanzamiento y endurecer DMARC.
- **Entradas fuera de horario**: `fn_daily_attendance` ahora las muestra (`off_schedule`, sin retardo) en lugar de «Sin registro». **PENDIENTE**: `fn_attendance_report` y los reportes Excel siguen usando la ventana del horario; revisar si deben incluirlas.
- **Infraestructura profesional (decisión del dueño)**: en algún momento se contratará un servidor y un hosting más profesional (hoy: Vercel y Supabase en plan gratuito). Al hacerlo se revisan juntos: dominio propio, SMTP con dominio (Resend/Brevo), planes de pago de Supabase y Vercel, respaldos y monitoreo. Sin fecha definida.

## 10. Recorrido manual del dueño (5 dic 2026)

Validado a mano por el dueño en producción (`checador-dev` + Vercel), con la cuenta de colaborador «Pablo» y la de administrador:

- ✅ Entrada, inicio de descanso, fin de descanso y salida, de acuerdo al horario establecido.
- ✅ Envío de invitación por correo vía Gmail (llegó).
- ✅ Lectura de códigos QR.
- ✅ Generación del reporte en Excel.
- ✅ Alta de una ausencia.
- ✅ Solicitud de vacaciones.
- ✅ Reabrir el checador instalado conserva la sesión.
- ✅ Subida de un PDF real en una ausencia.
- ✅ Aprobación de la solicitud de vacaciones por el administrador.

Con esto quedan **cubiertos** los pendientes «pantallas de etapa 8 sin recorrer con usuario real» y «Excel sin abrir». También quedan cubiertos «no se subió un PDF real» y la aprobación por el administrador. Sigue **sin confirmar** solo la compatibilidad en iPhone/Safari (se probó en Android/Chrome).

## 11. Perfil del colaborador (8 dic 2026)

`/perfil` ya lee datos reales (colaborador, empresa, sucursal, método de registro con la regla sucursal → empresa, horario vigente y rol) y el botón «Cerrar sesión» funciona. Se eliminó `demo-data.ts` y el aviso de datos de ejemplo. Verificado: typecheck, lint, 248 unitarias, 233 E2E y las mismas consultas con los permisos de un colaborador en la base (RLS). **PENDIENTE**: ver la pantalla con sesión real en el celular; no hay edición de datos propios ni cambio de contraseña desde el perfil (la contraseña se cambia con «Recuperar»).

## 12. Producción y demo (9 dic 2026)

- **`checador-prod` creado** (`zcaqaoebbxlnmffhvtcp`, us-east-1): las 12 migraciones están aplicadas, con pg_cron y el bucket `absence-documents`. Vercel (Production) apunta a prod y `https://checador.nesauratech.com` corre contra `checador-prod`. `checador-dev` queda para desarrollo.
- **Empresa demo**: «NesAuraTech» en prod (admin, supervisor de una sucursal y un colaborador; horario «nocturno» 09:20–12:00 L–V con 10 min de tolerancia, asignado a los tres; geocerca de 40 m; método GPS + QR). Se usará en el recorrido con el cliente; sus datos son de prueba y se borran antes de clientes reales.
- **Admin y supervisor como colaboradores**: nueva función `fn_register_self_as_employee` (migración `20261209040401`, prueba 47) y tarjeta en Personal. Navegación corregida: «Mi checador», «Mis ausencias» y regreso al Panel. Validado por el dueño.
- **Monitoreo**: `/api/health` desplegado (commit `2fd0d17`); el primer intento (`814daeb`) falló en el build de Vercel por `export const dynamic`, incompatible con Cache Components; corregido sin afectar producción. Monitor externo gratuito activo (avisa solo al cambiar de estado).
- **Respaldos**: el plan de `checador-prod` es el gratuito (sin respaldos automáticos, pausa por inactividad). **Decisión del dueño (cambiada el 12-dic-2026): pasar a Supabase Pro cuando el cliente pague** (respaldos diarios 7 días; PITR es un complemento de pago aparte). Los PDFs de `absence-documents` **no** entran en los respaldos de la base. **PENDIENTE**: confirmar el plan, restaurar un respaldo en un proyecto temporal y anotar cuánto tarda.

## 13. Pendientes antes de clientes reales (resumen; detalle en `docs/CHECKLIST_LANZAMIENTO.md`)

- Legal: el dueño entregó el paquete v2 el 12-dic-2026 (aviso, términos, contrato SaaS y anexo de datos), **todavía borradores sin publicar**; la revisión técnica y las contradicciones por resolver están en `docs/legal/REVISION_PAQUETE_LEGAL_v2.md`. Aviso de privacidad y términos (LFPDPPP, ubicación y comprobante médico), planes y precios. Soporte: canal y horario definidos el 12-dic-2026 (soporte.nesauratech@gmail.com, lunes a viernes de 8:00 a 18:00, excepto festivos); faltan tiempos de respuesta y mostrarlo en la app.
- Infraestructura: Supabase Pro + restauración probada, CI con GitHub Actions, región de Vercel, Sentry (listo en la rama `sentry-errores`; se activa en el plan gratuito cuando el dueño pase el DSN; ver sección 16).
- Seguridad: protección de contraseñas filtradas en prod, límite de intentos global, decidir si `/registro` queda abierto, rotar llaves de Resend y Gmail, endurecer DMARC.
- Validación: Safari/iPhone, varios dispositivos y empresas a la vez, prueba de carga HTTP, E2E con sesión real, plantillas de correo en español en prod, borrar datos de prueba.
- Funcionalidad: pantalla para adjuntar PDF a una ausencia existente, limpieza de PDFs huérfanos, mensaje de rechazo con distancia.
- Netlify: forzar HTTPS y definir dominio principal (acción del dueño).
- **Enlaces de correo (9-dic-2026)**: las invitaciones funcionan (llevan la sesión en el enlace). Confirmar correo y recuperar contraseña usan un código PKCE que solo sirve en el **mismo navegador** donde se pidió; si se abre desde otro (p. ej. la app de Gmail), sale «El enlace expiró o ya se usó». Probado por el dueño: con el mismo navegador funciona y la configuración de Auth de `checador-prod` (Site URL y Redirect URLs) está bien. **Código listo el 12-dic-2026** (página `/confirmar` + `POST /auth/confirm` con `verifyOtp`; el token se verifica al pulsar el botón, no al abrir el enlace, para que los escáneres de correo no lo gasten; pruebas `tests/unit/auth-confirm.test.ts`). **CERRADO el 12-dic-2026**: el dueño pegó las plantillas `recovery.html` y `confirmation.html` en Supabase de `checador-prod` y probó «Recuperar contraseña» abriendo el correo: el correo se ve bien y permitió cambiar la contraseña. Queda como verificación menor repetir la prueba de «Confirm sign up» con un registro nuevo. Los correos ya enviados con el enlace anterior siguen funcionando en el mismo navegador (`/auth/callback` se conserva).

- **Capturas de los manuales (actualizado 15-dic-2026):** el dueño pasó capturas reales de su recorrido en `checador-dev` (escritorio y celular Android). Se usan en `docs/capturas/manual/real/` con **nombres, direcciones, coordenadas y códigos QR difuminados** (panel, sucursales, horarios, incidencias, ausencias, festivos, comisiones —lista, nueva, editar fechas, turno especial—, pantalla QR, y en celular: escaneo de QR, descanso registrado, comisión próxima e historial). Siguen como **ilustraciones con datos de ejemplo** (franja amarilla, `docs/capturas/manual/ejemplo/`): Personal, Agregar colaborador, Configuración, Reportes, vista de supervisor (panel y comisiones) y, en el celular, Inicio con jornada abierta, Registrar entrada, Ausencias y Perfil. **PENDIENTE:** capturar esas pantallas con sesión real; no hay capturas del correo de invitación ni de la instalación en iPhone. Los originales sin difuminar no se guardan en el repositorio.

## 14. Etapa 11: comisiones y personal en campo (11 dic 2026) — **las 5 migraciones están aplicadas en `checador-prod` desde el 15-dic-2026; la rama se une a `main` el mismo día** (los textos «sin aplicar en prod» de abajo son históricos)

**12-dic-2026 — decisiones del dueño:** primera entrega = comisión + llegada validada, **sin rastreo**; recorrido (segunda entrega) con huecos posibles, sin app nativa; entrada, descanso y salida siempre validados contra el destino; admin crea para cualquiera y supervisor solo para su equipo; zona horaria elegida al crear la comisión; se registra al llegar. Spec en `prompts/12_comisiones_personal_campo.md`. **Reglas A, B y C confirmadas por el dueño el 12-dic-2026**: la llegada es la primera entrada validada en el destino, no se exige el QR de la sucursal durante la comisión, y mientras dure la comisión no se registra en la sucursal habitual. Las decisiones abiertas 1–4 de abajo quedaron respondidas; las 5 y 7 solo aplican a la segunda entrega.

Origen: videollamada del dueño con un cliente piloto (9-dic-2026). El cliente quedó contento con la demo y pidió resolver dos casos: (1) colaboradores que salen a otro estado y deben registrar al **llegar al destino**, y (2) saber **dónde estuvieron mientras viajan**. Poca frecuencia de falta de señal, pero debe contemplarse. **Aprobado por el dueño el 11-dic-2026 como propuesta documentada; no se ha empezado a programar y la Etapa 10 sigue en pausa.**

**Diseño propuesto (opción B + C):**
- **Comisión asignada**: admin o supervisor (con alcance) crea una comisión: colaborador, fechas, destino (punto en el mapa + radio) y zona horaria. Nueva tabla de comisiones y de puntos de viaje; cambio en `fn_register_attendance` (la función más delicada; migración nueva + pruebas SQL).
- **Enlace por WhatsApp**: botón «Compartir por WhatsApp» (enlace `wa.me`, sin costo). El enlace solo abre la comisión; hay que iniciar sesión, así que reenviarlo no da acceso. Envío automático con WhatsApp Business API queda para después (costo y aprobación de Meta).
- **Colaborador**: «Iniciar viaje» y «Registrar llegada». La llegada se valida en el servidor contra el GPS del destino; entrada, descanso y salida también en destino (por confirmar).
- **Recorrido durante el viaje (PWA)**: puntos de control y «modo viaje» (posición cada 1–5 min **solo con la app abierta y la pantalla encendida**; en iPhone se corta al bloquear). El reporte marca los huecos. **Limitación a comunicar al cliente**: una PWA no garantiza un recorrido continuo; eso requiere app nativa (cambio de stack, tiendas; solo si el cliente lo exige).
- **Sin internet**: fase 1 = solicitud de registro posterior con motivo, aprobada por supervisor (`fn_correct_attendance`, con auditoría). Fase 2 (solo si lo piden) = registro diferido guardado en el celular y marcado «sin validar» hasta aprobación; cambia la regla «sin cola silenciosa» y necesita aprobación explícita.
- **Reglas de privacidad propuestas**: rastreo solo entre «Iniciar viaje» y «Llegué», nunca fuera de la comisión ni del horario; indicador visible; el colaborador ve su propio recorrido; solo admin/supervisor con alcance lo consultan y cada consulta se audita; política de retención (propuesta 90 días); aviso de privacidad y consentimiento actualizados; **revisión legal (LFPDPPP) antes de venderlo**.

**Decisiones abiertas** (pendientes de responder):
1. ¿Basta «recorrido con posibles huecos» o el cliente exige garantía total (app nativa)?
2. ¿Entrada, descanso y salida se validan siempre en el destino?
3. ¿Los supervisores crean comisiones solo para su equipo?
4. ¿La zona horaria se elige al crear la comisión?
5. Frecuencia de los puntos (1–5 min) y tiempo de retención.
6. ¿Registran también al salir de casa o solo al llegar? (respuesta del cliente: al llegar)
7. Quién aprueba los registros sin validar.

**Estado de la primera entrega (12-dic-2026)** — reporte en `docs/reportes/etapa-11.md`. Hecho: migración `20261212110000_commissions.sql` aplicada **solo en `checador-dev`**, pruebas SQL 48a–48k (`supabase/tests/13_commissions_tests.sql`), pantalla `/comisiones` (crear, cancelar con motivo, compartir por WhatsApp) y tarjeta en Inicio. **PENDIENTE**: aplicar la migración en `checador-prod` y unir la rama (requieren aprobación del dueño); **14-dic-2026: hecho en el repo** (migración `20261214120000_commission_in_reports.sql`, pruebas SQL 49a–49f; **aplicada en dev el 14-dic-2026**, sin aplicar en prod): reportes y Excel marcan la comisión (columna «En comisión» y «Días en comisión»); recorrido, puntos de control, modo viaje y registro diferido sin conexión (segunda entrega, sin empezar); no se recorrió la pantalla con un usuario real (este entorno no inicia sesión).

**Pantallas QR vinculadas (15-dic-2026, opción B):** hecho en el repo y **aplicado solo en `checador-dev`** (migración `20261215100000_qr_displays.sql`, pruebas SQL 52a–52m). **Probada por el dueño en una tableta real (15-dic-2026): todo bien** (vincular, pantalla completa, sin internet, revocar; modelo y navegador sin anotar). **PENDIENTE:** aplicar en `checador-prod` junto con las otras 4 migraciones de la etapa 11 (requiere aprobación del dueño). Detalle en `docs/reportes/etapa-11.md`.

**Migración a producción (15-dic-2026, aprobada por el dueño):** las 5 migraciones de la etapa 11 se aplicaron en `checador-prod` en orden (`commissions`, `commission_in_reports`, `commission_edit_dates`, `commission_shift`, `qr_displays`; versiones `20261215174834` a `20261215175011`) sin errores. Verificado contra la huella de `checador-dev` tomada antes de cambiar de conector: **tablas, columnas (204), políticas (26), índices (58) y restricciones (111) idénticas**. Las 61 funciones tienen el mismo nombre y firma; el hash combinado (cuerpo + permisos) no coincide en ninguna, incluso en las que esta etapa no tocó, así que **no se pudo comparar uno a uno con Dev** (ya no es visible). Lo que sí se verificó: el cuerpo de las 61 funciones en prod coincide con el que sale de aplicar las migraciones del repo en una base local (56 idénticas y 5 que solo difieren en comentarios SQL, de migraciones anteriores); en prod solo `fn_pair_qr_display` y `fn_display_issue_qr` son ejecutables por `anon`; `commissions`, `qr_displays` y `qr_tokens` tienen RLS y sin escritura directa para `authenticated`. Asesor de seguridad de prod: mismos avisos ya entendidos que en dev (las dos funciones de la tableta y las funciones `SECURITY DEFINER` para usuarios con sesión, por diseño). **PENDIENTE (dueño):** activar la protección contra contraseñas filtradas en Auth de prod (plan Pro).

## 15. Cierre documental de la Etapa 10 (12 dic 2026)

Reporte: `docs/reportes/despliegue-lanzamiento.md`. Alta del piloto y soporte: `docs/ALTA_EMPRESA_PILOTO.md`. **La etapa queda cerrada en documentación y verificación; no se puede declarar lanzada.** Siguen abiertos (los decide o ejecuta el dueño): texto legal definitivo, planes y precios, canal de soporte, empresa piloto, Pro y restauración probada (cuando el cliente pague), Safari/iPhone, prueba multidispositivo, revocar `EXECUTE` a funciones internas, Sentry (pide aprobación) y staging.

**Producción vacía (12-dic-2026):** por orden del dueño se borró la empresa demo «NesAuraTech» y los 3 usuarios de `checador-prod` (la sección 12 describe esa demo, que ya no existe). Verificado: todas las tablas en 0, RLS y triggers intactos, 12 migraciones, `/api/health` en `ok`. Copia previa entregada al dueño (fuera del repositorio). **Pendiente (dueño):** borrar el PDF de ausencia que quedó en Storage → `absence-documents`. El primer acceso será la invitación del piloto desde Authentication → Users → Invite user.\n\n**Registro cerrado (12-dic-2026):** decidido que solo NesAura crea empresas. Código desplegado (`d3b368d`): `/registro` informativo y la portada reenvía a `/bienvenida` las invitaciones enviadas desde el panel de Supabase. **Verificado (12-dic-2026):** `disable_signup` es `true` en `checador-dev` y en `checador-prod`; CI verde para `d3b368d` y `3c2e773`; la rama remota `cierre-registro` ya no existe. **Invitación probada con el registro cerrado (12-dic-2026):** en dev (09:45 UTC) y en prod (09:35 UTC) la invitación del panel respondió 200 y el usuario aceptó y entró, según los registros de Auth; con `disable_signup: true` confirmado. El usuario de prueba quedó en `checador-prod` (confirmado, sin empresa): borrarlo antes de clientes reales. **Limpieza:** las 3 variables de Preview de la rama `cierre-registro` ya están borradas en Vercel (verificado el 12-dic-2026; las 4 de Production siguen intactas y `/api/health` responde `ok`). **Pendiente (dueño):** restaurar Site URL y Redirect URLs de `checador-dev` (se cambiaron a la vista previa); no se puede verificar desde aquí.


## 16. Sentry — monitoreo de errores: SE ACTIVA EN EL PLAN GRATUITO (decisión del dueño, 15 dic 2026)

**Actualización 15-dic-2026:** el dueño decidió activarlo solo si es gratuito. El plan Developer de Sentry es gratis (5,000 errores al mes y 1 usuario, según su página de precios); si se agota la cuota, Sentry deja de recibir errores y no cobra a menos que se pase a un plan de pago. La rama `sentry-errores` se actualizó con `main` (conflictos solo en docs) y el aviso de privacidad pasó a la versión 1.2 con Sentry como proveedor (servidores en EE. UU.; **hay que elegir esa región al crear el proyecto**). **Hecho el 15-dic-2026:** el dueño creó la cuenta y el proyecto Next.js en Sentry (región EE. UU.) y entregó el DSN; ya está en Vercel Production como `NEXT_PUBLIC_SENTRY_DSN`. **PENDIENTE:** unir la rama `sentry-errores` a `main` (requiere aprobación del dueño; sale a producción el aviso v1.2) y comprobar un error real en Sentry. Decisión anterior (12-dic-2026, reemplazada): no desplegar hasta tener mínimo 2 empresas reales. El código está listo y probado en la rama `sentry-errores` (PR #1 en borrador, CI en verde, no unido a `main`). Es complementario al monitor externo de `/api/health`: ese avisa si el sitio o la base se caen; Sentry avisa de errores dentro de la app cuando el sitio sigue arriba.

- **Qué incluye**: `@sentry/nextjs` 11.27.0, solo captura de errores (navegador, servidor, edge) y pantalla de error global; sin rastreo ni grabación de pantalla; apagado sin DSN. En Sentry v11 lo no indicado se recolecta todo, por eso `dataCollection` va apagado de forma explícita y cada evento pasa por un filtro (correos, tokens y coordenadas ocultos; URL sin consulta ni `#...`).
- **Verificado**: lint, typecheck, 292 pruebas, build con y sin DSN, E2E de navegación e inicio, y un error real con datos personales enviado a un receptor local (llegó filtrado, sin cookies, encabezados, IP ni usuario).
- **Para activarlo (cuenta, proyecto y DSN ya hechos el 15-dic-2026; falta unir y probar)**: `NEXT_PUBLIC_SENTRY_DSN` ya está en Vercel Production (`SENTRY_AUTH_TOKEN`, `SENTRY_ORG` y `SENTRY_PROJECT` solo si se quieren mapas de código), aprobar el despliegue, comprobar un error real en Sentry, y tener a Sentry incluido en el aviso de privacidad (ya está en `docs/legal/BORRADOR_LEGAL_PARA_REVISION.md`). Al unir la rama puede haber conflictos menores en `docs/` porque este texto también se editó en `main`.
- **Hallazgo aparte (revisado el 15-dic-2026: el override de `unzipper` rompe el build y se revirtió; queda justificado en `docs/REPORTE_SEGURIDAD.md` §4; ya existía, no lo causa Sentry)**: `npm audit --omit=dev` reporta 2 altas y 6 moderadas, todas por `exceljs` (aviso nuevo de `unzipper`, «Zip Slip»). La app solo **genera** Excel y no abre `.zip` de terceros, por lo que la exposición parece baja; `docs/REPORTE_SEGURIDAD.md` ya refleja las 2 altas y 6 moderadas.

## 17. Textos legales publicados (12 dic 2026)

El dueño entregó el paquete legal v2 (aviso de privacidad, términos y contrato SaaS con anexo de datos) y confirmó que **ya fue validado por abogado**. Se ajustó al comportamiento real de la app (comisiones, soporte, proveedores, autoridad vigente, retención) y se quitaron las notas internas. **Publicados en la app:** `/privacidad` (Aviso de Privacidad Integral) y `/terminos` (Términos y Condiciones de Uso), con datos en `src/lib/legal/`. El contrato SaaS no se publica: es por cliente y lleva campos en blanco; se entregó al dueño como `.docx`.

- **Apellido (15-dic-2026):** el dueño confirmó «Gaytán»; corregido en el Aviso de privacidad y en los Términos publicados.
- **Abiertos para el dueño:** el plazo de «menos de 12 horas» para suprimir los datos al cancelar **lo ejecuta NesAura a mano** (no hay borrado automático en la app); jurisdicción del contrato (`[CIUDAD Y ESTADO]`); IVA y fechas de pago por cliente; el sitio `nesauratech.com/privacidad` no se actualizó (el Aviso apunta ahora a `checador.nesauratech.com/privacidad`).
- **Si cambia el sistema, hay que actualizar los textos:** activar Sentry u otra analítica, la segunda entrega de comisiones (recorrido: dejaría de ser cierto «sin rastreo continuo») o cambiar de proveedor/región.
- Los manuales siguen en la rama de la etapa 11; al unirla, enlazar «Tus datos» al aviso publicado.

- [x] OpenStreetMap (búsqueda de direcciones de comisiones) agregado a la lista de proveedores del Aviso de privacidad (sección 7); versión 1.1 del 15-dic-2026. Sale a producción al unir la etapa 11.

## 18. Registro de jornada (26 dic 2026)

Terminado en la rama `jornada-dev`; falta aplicarlo en producción. Pasos, hallazgos de seguridad y pendientes: `docs/MIGRACION_JORNADA_PRODUCCION.md`.
