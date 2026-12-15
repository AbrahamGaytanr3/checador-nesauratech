> **Documento histórico (15-dic-2026):** este borrador quedó **sustituido por los textos publicados**, que son la fuente vigente: `src/lib/legal/aviso-privacidad.ts` y `src/lib/legal/terminos-servicio.ts` (páginas `/privacidad` y `/terminos`). Las marcas «[POR DEFINIR]» de abajo ya no aplican.

---
title: "Checador de Entrada Digital — Borrador legal para revisión de abogado"
subtitle: "NesAura Tech · Versión borrador 1 · 12 de diciembre de 2026"
---

# Cómo leer este documento

**Este es un BORRADOR técnico-operativo, no un documento legal.** Lo preparó el equipo de desarrollo para que un abogado lo revise, corrija y complete. **No debe publicarse en la aplicación ni entregarse a clientes sin esa revisión.** Hoy las páginas `/privacidad` y `/terminos` de la app solo muestran un aviso de «pendiente de revisión legal».

- Todo lo marcado como **[POR DEFINIR]** es información que solo el dueño o el abogado pueden aportar (razón social, domicilio, correo de contacto, precios, plazos, jurisdicción). No se inventó ninguno.
- Las secciones «Qué hace hoy el sistema» describen hechos **verificados en el código y la base de datos** al 12-dic-2026. El texto legal que los rodea es solo propuesta de redacción.
- Las cifras de conservación son **propuestas a validar**, no decisiones tomadas.
- Contenido: (A) Datos que trata el sistema, (B) Aviso de privacidad integral, (C) Aviso corto para colaboradores y texto de consentimiento, (D) Términos y condiciones, (E) Preguntas para el abogado.

# A. Qué datos trata el sistema (hechos verificados)

| Dato | Quién lo genera | Cuándo | Dónde se guarda |
|---|---|---|---|
| Nombre completo, correo, clave de colaborador | El administrador de la empresa al dar de alta al colaborador | Al invitar o dar de alta | Tablas de colaboradores y perfiles |
| Correo y contraseña de acceso | El usuario | Al aceptar la invitación | Servicio de autenticación (la contraseña se guarda cifrada, no en texto) |
| Rol (administrador, supervisor, colaborador) y sucursal asignada | El administrador | Al dar de alta | Tabla de roles |
| Registro de asistencia: tipo de movimiento (entrada, inicio y fin de descanso, salida), fecha y hora oficial del servidor, zona horaria, método (GPS, QR o ambos) | El colaborador al pulsar el botón; la hora la fija el servidor | En cada registro | Tabla de eventos de asistencia |
| **Ubicación GPS en el momento del registro**: latitud, longitud, precisión y distancia a la sucursal | El teléfono del colaborador, con su permiso | Solo cuando registra con método GPS | Tabla de eventos de asistencia |
| Código QR leído (identificador del código vigente de la sucursal) | El colaborador al escanear | Solo con método QR | Tabla de eventos de asistencia |
| Intentos de registro rechazados: tipo, método, motivo, precisión y distancia (**no se guardan las coordenadas**) | El sistema | Cuando un registro se rechaza | Tabla de intentos |
| Incidencias (p. ej. falta de entrada, jornada abierta) | El sistema o el supervisor | Al detectarse | Tabla de incidencias |
| Ausencias y permisos: tipo, fechas, motivo escrito, decisión y nota | El colaborador o la gestión | Al solicitarlas | Tabla de ausencias |
| **Comprobante en PDF (p. ej. incapacidad médica)** | El colaborador o la gestión | Al adjuntarlo | Almacenamiento privado de archivos |
| Bitácora de auditoría: quién cambió qué y cuándo, con los datos antes y después | El sistema | En altas, cambios, correcciones y anulaciones | Tabla de auditoría |
| Datos de la empresa (nombre, razón social, zona horaria, sucursales, geocercas) | El administrador | Al configurar | Tablas de empresa y sucursales |

**Lo que el sistema NO hace hoy** (verificado): no rastrea la ubicación de forma continua ni en segundo plano (solo al registrar); no guarda fotos ni video (la cámara solo se usa en el teléfono para leer el QR y la app no envía imágenes a ningún servidor); no usa cookies publicitarias ni herramientas de analítica o seguimiento; no vende ni cede datos a terceros con fines comerciales.

**Cookies y almacenamiento en el navegador:** solo las necesarias para mantener la sesión iniciada y un archivo de apoyo de la aplicación instalable (pantalla sin conexión e íconos).

**Proveedores que intervienen** (para el apartado de transferencias y encargados): Supabase (base de datos, autenticación y archivos; el proyecto de producción está en la región us-east-1, Estados Unidos), Vercel (alojamiento de la aplicación web; región por confirmar), Resend (envío de correos de invitación y recuperación de contraseña) y Cloudflare (DNS del dominio). **Sentry** (monitoreo de errores, Estados Unidos) está programado pero **aún no activo en producción**: cuando se active recibirá solo el error técnico (mensaje con correos, coordenadas y tokens ocultos, página sin parámetros, navegador y sistema); sin usuario, IP, cookies, encabezados ni contenido de las peticiones. Debe estar en el aviso desde el día en que se active.

# B. Aviso de privacidad integral (propuesta de redacción)

> **[ABOGADO: confirmar el esquema de responsabilidad.]** Se propone que la **empresa cliente sea la «responsable»** de los datos de sus colaboradores (es su patrón y decide para qué se tratan) y que **NesAura Tech actúe como «encargado»** que los trata por cuenta del cliente, mediante un contrato de tratamiento. NesAura Tech sería **responsable** únicamente de los datos de las cuentas de administración del servicio y de la relación comercial con el cliente.

## 1. Identidad y domicilio

Responsable de los datos de las personas usuarias que administran el servicio: **[POR DEFINIR: razón social o nombre completo de NesAura Tech]**, con domicilio en **[POR DEFINIR]**.

Responsable de los datos de los colaboradores: la empresa que le dio de alta en el Checador Digital (su patrón). NesAura Tech trata esos datos como encargado.

## 2. Datos personales que se tratan

Nombre completo, correo electrónico, clave de colaborador, rol y sucursal; fecha, hora y tipo de cada registro de asistencia; **ubicación geográfica (latitud, longitud y precisión) en el momento de cada registro con GPS**; identificador del código QR escaneado; incidencias, ausencias y permisos con su motivo; y, cuando se adjunten, **comprobantes en PDF** que pueden contener **datos personales sensibles de salud** (por ejemplo, una incapacidad médica). También se guarda una bitácora de auditoría de los cambios realizados en el sistema.

## 3. Datos personales sensibles

Los comprobantes médicos que se adjunten a una ausencia pueden contener datos de salud. Solo se tratan para justificar la ausencia, solo los consultan las personas autorizadas de la empresa y se almacenan en un espacio privado. **[ABOGADO: definir si se requiere consentimiento expreso y por escrito, y su forma.]**

## 4. Finalidades

**Necesarias para el servicio:**
1. Crear y administrar las cuentas de acceso.
2. Registrar la asistencia (entrada, descanso y salida) con hora oficial del servidor.
3. Validar que el registro se hizo en el lugar autorizado (ubicación GPS y/o código QR), según el método que la empresa configuró.
4. Mostrar al colaborador su historial y al supervisor o administrador la asistencia de su equipo.
5. Gestionar incidencias, ausencias, permisos y correcciones, con registro de auditoría.
6. Generar reportes y exportaciones para la empresa.
7. Enviar correos del servicio (invitación, confirmación y recuperación de contraseña).
8. Mantener la seguridad del sistema y prevenir fraudes o accesos no autorizados.

**Adicionales:** **[ABOGADO/DUEÑO: no hay finalidades adicionales hoy; si se agregan (por ejemplo, mejora del servicio con datos estadísticos), indicarlas aquí y dar al titular una forma de negarse].**

## 5. Cómo se obtienen los datos

Los proporciona la propia persona (en el teléfono, al registrar) o la empresa (al darla de alta). El sistema genera automáticamente la hora de cada registro.

## 6. Transferencias y proveedores

NesAura Tech no vende ni cede los datos a terceros con fines comerciales. Para operar, utiliza proveedores que tratan datos **por cuenta de NesAura Tech** (alojamiento, base de datos, correo): Supabase, Vercel y Resend, entre otros que se pudieran agregar. Parte de ese tratamiento se realiza en **servidores ubicados en Estados Unidos**. **[ABOGADO: confirmar si estas son «remisiones» a encargados o «transferencias», qué cláusulas contractuales se requieren y cómo informarlo.]**

La empresa cliente puede ver los datos de sus propios colaboradores según el rol de cada persona (administrador, supervisor, colaborador). Los datos de una empresa **no son visibles para otra** (aislamiento técnico por empresa).

## 7. Conservación

**[PROPUESTA A VALIDAR — decisión pendiente del dueño y del abogado]**

| Dato | Plazo propuesto |
|---|---|
| Registros de asistencia (incluida ubicación) | **[POR DEFINIR]**; propuesta del equipo técnico: 12 meses para las coordenadas |
| Intentos de registro rechazados | Propuesta: 90 días |
| Comprobantes en PDF | **[POR DEFINIR]** |
| Bitácora de auditoría | **[POR DEFINIR]** |
| Cuenta y datos tras la baja del colaborador | Se conserva el historial (baja lógica); plazo **[POR DEFINIR]** |
| Datos de la empresa si cancela el servicio | **[POR DEFINIR]** (exportación y borrado) |

> **[ABOGADO: considerar los plazos de conservación de documentos laborales que correspondan al patrón.]** Hoy el sistema **no borra automáticamente** ningún dato por antigüedad; la política de retención todavía no está implementada.

## 8. Derechos ARCO y revocación

La persona titular puede **acceder, rectificar, cancelar u oponerse** al tratamiento de sus datos, y revocar su consentimiento, enviando una solicitud a **[POR DEFINIR: correo o medio del área responsable]** con: nombre completo, medio para responderle, descripción clara de lo que solicita y copia de una identificación. La respuesta se dará en **[POR DEFINIR: plazo]**.

Si la persona es colaborador, la solicitud se dirige primero a su empresa (responsable). **[ABOGADO: definir cómo se canalizan las solicitudes que lleguen a NesAura Tech y quién resuelve cada una.]**

## 9. Medidas de seguridad (hechos verificados)

- Cada empresa solo puede ver sus datos; el aislamiento se aplica en la base de datos, no solo en la pantalla.
- Las reglas de validez de un registro (hora, ubicación, secuencia) se aplican en el servidor, no en el teléfono.
- Las correcciones de asistencia no borran el registro original: se anulan o se agregan con motivo y quedan en la bitácora.
- Los archivos PDF se guardan en un espacio privado con acceso por permisos.
- Las claves de administración del servicio no se exponen en la aplicación.
- La conexión usa HTTPS.

> **[ABOGADO: no prometer más de lo anterior.]** Hoy el proyecto de producción está en el plan gratuito de Supabase, **sin respaldos automáticos**; ese plan cambiará a uno con respaldos cuando el primer cliente pague.

## 10. Cambios al aviso

Los cambios se publicarán en **[POR DEFINIR: dirección de la página del aviso]** y se avisará por **[POR DEFINIR: medio]**. Fecha de la última actualización: **[POR DEFINIR]**.

## 11. Autoridad

Si considera que su derecho a la protección de datos fue vulnerado, puede acudir a la autoridad competente en México. **[ABOGADO: nombre vigente de la autoridad y vía de queja.]**

# C. Aviso corto para colaboradores y consentimiento de ubicación y cámara

> **[ABOGADO: revisar.]** El **cliente** (la empresa) debe entregar este aviso a sus colaboradores, porque es el responsable. Se propone que el aviso corto aparezca también en la aplicación antes del **primer** registro, con un botón para aceptar. Hoy la app **no tiene** esa pantalla de consentimiento; es una mejora pendiente (checklist de lanzamiento).

## C.1 Aviso corto

**[Nombre de la empresa]** usa el Checador Digital, de NesAura Tech, para registrar tu asistencia. Al registrar tu entrada, descanso o salida se guardan tu nombre, la fecha y hora, y, si tu empresa usa GPS, **tu ubicación en ese momento** (no se rastrea tu ubicación fuera del registro). Con QR, la cámara solo sirve para leer el código y no se guardan fotos ni video. Tus datos se usan para controlar la asistencia y gestionar incidencias y ausencias. Si adjuntas un comprobante médico, es un dato sensible que solo verá el personal autorizado. Puedes ejercer tus derechos ARCO ante **[POR DEFINIR]**. Aviso completo: **[POR DEFINIR: enlace]**.

## C.2 Texto de consentimiento antes del primer registro (propuesta)

«Para registrar tu asistencia, la aplicación necesita (1) tu ubicación en el momento de pulsar el botón y/o (2) la cámara para leer el código QR de tu sucursal. No se rastrea tu ubicación en segundo plano y no se guardan imágenes. Puedes leer el aviso de privacidad completo. ☐ He leído el aviso de privacidad y acepto el uso de mi ubicación y cámara para registrar mi asistencia.»

# D. Términos y condiciones del servicio (propuesta de redacción)

> **[ABOGADO: todo este apartado es una estructura inicial; redactar o sustituir según la figura legal de NesAura Tech.]**

## 1. Partes y objeto

El presente documento regula el uso del servicio «Checador de Entrada Digital» (el «Servicio»), prestado por **[POR DEFINIR: razón social]** (**NesAura Tech**) a empresas (el «Cliente»). El Servicio permite al Cliente registrar y consultar la asistencia de sus colaboradores mediante GPS, código QR o ambos.

## 2. Alta del Cliente y de las personas usuarias

El alta de una empresa **la realiza NesAura Tech por invitación**; no existe registro público. El administrador del Cliente invita a sus supervisores y colaboradores, quienes crean su propia contraseña. El Cliente es responsable de que las altas, bajas y roles reflejen la realidad de su organización y de custodiar las cuentas de sus usuarios.

## 3. Función del Servicio y responsabilidades del Cliente

El Servicio **registra y consulta** asistencia; no calcula nómina ni sustituye las obligaciones laborales, fiscales o de seguridad social del Cliente. El Cliente es el **patrón** y el **responsable** del tratamiento de los datos personales de sus colaboradores; entre otras cosas, debe informarles el aviso de privacidad, obtener los consentimientos que correspondan (incluido el de ubicación) y atender sus solicitudes ARCO. **[ABOGADO: precisar y soportar con un contrato de tratamiento de datos entre NesAura Tech y el Cliente.]**

## 4. Uso aceptable

Está prohibido: registrar asistencia por otra persona; falsificar ubicación o códigos QR; intentar acceder a datos de otra empresa; vulnerar la seguridad del Servicio; usarlo con fines distintos al control de asistencia.

## 5. Planes, precios y pago

Los planes definen, entre otros, el número máximo de colaboradores activos (el sistema ya impide invitar más allá del límite del plan). **[POR DEFINIR: planes, precios, moneda, impuestos, periodicidad, forma de pago, facturación, qué pasa si no se paga.]**

## 6. Disponibilidad y soporte

NesAura Tech procurará mantener el Servicio disponible, pero **[POR DEFINIR: si se ofrece un nivel de disponibilidad, ventanas de mantenimiento, canal de soporte, horario y tiempos de respuesta]**. El sistema no guarda registros sin conexión: si el teléfono no tiene internet, el registro no se realiza y la aplicación lo indica.

## 7. Exactitud de la ubicación

La ubicación GPS depende del teléfono, del lugar (interiores, edificios) y de los permisos concedidos. El sistema rechaza registros con precisión insuficiente o fuera de la zona autorizada; el Cliente puede corregir mediante el procedimiento de correcciones con motivo y auditoría.

## 8. Datos del Cliente, exportación y terminación

Los datos de asistencia pertenecen al Cliente. Al terminar el servicio: **[POR DEFINIR: plazo para exportar los datos, formato, plazo de conservación posterior y borrado definitivo]**. **[ABOGADO: causas de suspensión y de terminación por ambas partes, avisos y plazos.]**

## 9. Propiedad intelectual

El software, la marca y el diseño del Servicio son de NesAura Tech. El Cliente recibe una licencia limitada, no exclusiva e intransferible para usarlo mientras esté vigente su contrato. **[ABOGADO.]**

## 10. Limitación de responsabilidad

**[ABOGADO: redactar la limitación de responsabilidad, exclusión de daños indirectos y topes, compatibles con la ley aplicable.]**

## 11. Modificaciones

**[POR DEFINIR: cómo y con qué anticipación se avisan los cambios a estos términos.]**

## 12. Ley aplicable y jurisdicción

**[ABOGADO: ley aplicable, tribunales competentes y, en su caso, mecanismo de solución de controversias.]**

# E. Preguntas para el abogado

1. ¿Es correcto el esquema «cliente = responsable, NesAura Tech = encargado»? ¿Qué contrato de tratamiento de datos debe firmarse con cada cliente?
2. ¿Qué consentimiento se necesita para la **ubicación** y para los **comprobantes médicos** (dato sensible)? ¿Debe ser expreso y por escrito, o basta aceptarlo en pantalla?
3. ¿El uso de Supabase, Vercel y Resend (servidores en Estados Unidos) constituye remisión a encargados o transferencia internacional? ¿Qué debe decir el aviso?
4. Plazos de conservación recomendados para registros de asistencia, ubicación, comprobantes y bitácora, y qué hacer con los datos cuando el cliente cancela.
5. Procedimiento para atender solicitudes ARCO cuando llegan a NesAura Tech pero el responsable es el cliente.
6. Datos fiscales y forma de facturación de NesAura Tech (persona física o moral).
7. Estructura de los planes, impuestos y cláusulas de falta de pago y terminación.
8. Limitación de responsabilidad y ley aplicable.
9. Si se ofrece a un cliente el rastreo de personal en campo (propuesta de Etapa 11, sin desarrollar), ¿qué consentimientos, límites y avisos adicionales exigiría?
10. ¿Algún aviso o cláusula especial por tratarse de un control de asistencia de personas trabajadoras?
