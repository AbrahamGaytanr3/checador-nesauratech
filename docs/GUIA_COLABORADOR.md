# Manual del colaborador — Checador Digital NesAura

> Versión del 12 de diciembre de 2026. Las capturas de acceso y las tomadas en un celular real (escaneo del QR, confirmación de descanso, comisión e historial) son reales, con nombres y direcciones difuminados. Las que llevan una franja amarilla son **ilustraciones con datos de ejemplo** (empresa y personas ficticias) y se sustituirán por capturas reales. Falta validar la instalación en iPhone.

Sitio: https://checador.nesauratech.com

## 1. Qué es y qué necesitas
El Checador Digital registra tu **entrada, descansos y salida** desde tu celular. Para que cuente, la app valida que estés en el lugar correcto (con la **ubicación** del celular y, si tu empresa lo pide, con un **código QR**).

Necesitas: un celular con internet, el permiso de **ubicación** y, si tu empresa usa QR, el permiso de **cámara**.

## 2. Primer acceso (por invitación)
En el Checador Digital **nadie se registra solo**: tu administrador te invita.

1. Recibirás un correo de `no-reply@nesauratech.com` con el asunto «Te invitaron al Checador Digital». Si no lo ves, revisa **spam**.
2. Pulsa el enlace del correo. Se abre una pantalla que dice «Bienvenido al checador» mientras valida tu invitación.
3. **Crea tu contraseña** (mínimo **10 caracteres**) y confírmala.
4. Quedas dentro de la app, en **Inicio**.

**La invitación vence a las 24 horas.** Si dice que expiró o que ya se usó, pide a tu administrador que te la **reenvíe**.

Si entras a «Registro» desde el sitio, verás que el alta es por invitación: no hay formulario para crear una cuenta por tu cuenta.

![Pantalla «Registro por invitación»](capturas/manual/registro-por-invitacion.png)

### Iniciar sesión otra vez
Abre el sitio, escribe tu **correo** y tu **contraseña** y pulsa «Entrar». Si tu cuenta fue desactivada, la app te lo dirá; habla con tu administrador.

![Pantalla de acceso](capturas/manual/acceso.png)

### Si olvidaste tu contraseña
1. En la pantalla de acceso pulsa «¿Olvidaste tu contraseña?», escribe tu correo y pulsa «Enviar enlace».

![Pantalla «Recuperar contraseña»](capturas/manual/recuperar-contrasena.png)

2. Abre el correo que te llega y pulsa el enlace. **Ábrelo en el mismo navegador donde lo pediste**: si lo abres desde otro (por ejemplo, desde la app de Gmail), puede decir «El enlace expiró o ya se usó».
3. En la pantalla «Elige tu nueva contraseña» pulsa el botón para continuar y escribe la nueva (mínimo 10 caracteres).

Si ves «Tu cuenta aún no tiene acceso», tu usuario existe pero todavía no está dado de alta como colaborador activo: pide a tu administrador que lo revise.

## 3. Instalar la app en tu celular
- **Android (Chrome):** abre el sitio, pulsa el menú ⋮ y elige **Instalar aplicación** o **Añadir a pantalla de inicio**.
- **iPhone (Safari):** abre el sitio, pulsa **Compartir** y elige **Añadir a pantalla de inicio**. *(Pendiente de validar en iPhone.)*

Después abre la app desde su ícono, no desde el navegador. La sesión se conserva al cerrarla y volver a abrirla.

## 4. Registrar tu jornada
En **Inicio** verás tu nombre, tu sucursal, el reloj y tu **estado** («Sin jornada abierta», «Trabajando» o «En descanso»). El botón grande cambia según lo que te toca:

| Estado | Botones disponibles |
|---|---|
| Sin jornada abierta | Registrar entrada |
| Trabajando | Iniciar descanso · Registrar salida |
| En descanso | Terminar descanso |

**Cómo se registra:**
1. Pulsa el botón. Permite el acceso a tu **ubicación** (y a la **cámara** si hay QR).
2. Si tu empresa usa **QR**, escanea el código que muestra la pantalla de tu sucursal. Si usa **GPS + QR**, la app te pide ambas cosas en el mismo registro.
3. Espera el mensaje de confirmación. **Solo cuenta como registrado cuando la app lo confirma.** Si dice error, léelo: te dice qué pasó y puedes volver a intentarlo.

Debajo del botón ves tu **método de registro** (GPS, QR o GPS + QR) y tu **último movimiento**.

![Inicio con jornada abierta: Iniciar descanso y Registrar salida](capturas/manual/ejemplo/colaborador-inicio-trabajando.png)

![Inicio sin jornada abierta: Registrar entrada](capturas/manual/ejemplo/colaborador-inicio-registrar-entrada.png)

![Escaneo del QR de la sucursal para iniciar el descanso](capturas/manual/real/colaborador-escaneo-qr.png)

![Confirmación de inicio de descanso](capturas/manual/real/colaborador-descanso-registrado.png)

La hora que se guarda es la del **servidor**, en la zona horaria de tu sucursal; no depende de la hora de tu celular. Si tocas el botón dos veces seguidas, solo se registra una vez.

## 5. Si te mandan en comisión (trabajo fuera de tu sucursal)
Una **comisión** es un periodo en que tu empresa te asigna trabajar en otro lugar (por ejemplo, una obra o un cliente en otra ciudad). Tu supervisor o administrador la crea; a veces te comparte los datos por WhatsApp.

**Cómo lo verás:** en **Inicio** aparece una tarjeta azul «Comisión: [destino]» con las fechas, a cuántos metros debes estar del destino y si tu llegada ya quedó registrada.

![Inicio con la tarjeta de comisión](capturas/manual/real/colaborador-inicio-comision.png)

**Qué cambia mientras dure la comisión:**
- Entrada, descanso y salida se validan **en el destino de la comisión**, no en tu sucursal. Al llegar, tu **primera entrada** dentro del destino es tu **llegada**; no hay otro botón.
- Solo se usa **GPS**: **no necesitas escanear el QR** de tu sucursal.
- La hora que ves y la de tus registros es la de la **zona horaria del destino**.
- **No puedes registrar desde tu sucursal habitual** mientras la comisión esté vigente. Si desde tu sucursal intentas registrar, la app dirá algo como «No se pudo registrar: estás fuera del destino de tu comisión (…)». Si necesitas volver antes de que termine, pide a tu supervisor que **cancele** la comisión (y cree otra si hace falta).
- La comisión **termina sola** al pasar su última fecha; tu registro vuelve a ser en tu sucursal y la tarjeta desaparece.

**Importante:** la app **no te rastrea durante el viaje**. Solo se guarda tu ubicación en el momento en que registras, como siempre. Los registros hechos en comisión se conservan aunque la comisión se cancele.

Si no tienes señal al llegar, la app no guarda nada en silencio: muestra un error y puedes reintentar cuando haya conexión. Si no pudiste registrar a tiempo, avisa a tu supervisor para que lo corrija.

## 6. Si algo falla
| Mensaje o problema | Qué hacer |
|---|---|
| Estás fuera del área permitida | Acércate al lugar de trabajo (o al destino de tu comisión) y vuelve a intentar |
| Ubicación imprecisa | Activa el GPS y sal un momento de lugares cerrados; la app pide intentar en un lugar abierto |
| Pide activar la ubicación | Permite la ubicación en el navegador o en la configuración del celular |
| El código QR venció o no es de tu sucursal | Pide al supervisor que muestre el código vigente |
| Sin conexión | Conéctate a internet y reintenta; no se guarda nada en silencio |
| «Este movimiento ya fue registrado» o «No es posible realizar este movimiento con el estado actual» | Revisa tu estado en Inicio: el botón disponible es el que sigue en tu jornada |
| Olvidaste registrar o te equivocaste | En **Historial**, pulsa «Solicitar corrección» en ese día (hasta 15 días después) y explica el motivo. Tu supervisor la aprueba o rechaza y ves la respuesta ahí mismo. Nunca se borra nada |
| Hoy trabajas desde casa | Si tu ficha marca teletrabajo, Inicio lo avisa y no te pide ubicación ni QR |

## 7. Historial, ausencias y perfil
- **Historial:** tus movimientos de cada día. Un registro **anulado** aparece marcado como tal.
- **Ausencias:** pulsa «Solicitar ausencia» y elige **Vacación**, **Permiso con goce**, **Permiso sin goce** o **Incapacidad**. Indica las fechas (máximo 121 días, desde 30 días atrás) y un motivo de al menos 5 caracteres. Para una incapacidad puedes adjuntar un **PDF** (máximo 5 MB; solo lo ven tú y tu supervisor). Tu supervisor la **aprueba o rechaza** y verás el estado ahí mismo. **Hasta que la apruebe, el día cuenta como un día normal de trabajo.** Puedes cancelar una solicitud pendiente.
- **Perfil:** tus datos, sucursal, método de registro, horario, rol y **Cerrar sesión**.

![Historial](capturas/manual/real/colaborador-historial.png)

![Ausencias](capturas/manual/ejemplo/colaborador-ausencias.png)

![Perfil](capturas/manual/ejemplo/colaborador-perfil.png)

Si tu empresa te dio un rol de supervisor o administrador **y** quieres checar, tu administrador usa «Registrarme como colaborador» en Personal; ahí verás también «Mi checador» y «Mis ausencias».

## 8. Tus datos
La app usa tu **ubicación** (y la cámara si hay QR) solo para validar tu registro. Si adjuntas una incapacidad, el PDF es un dato de salud y se guarda de forma privada. Consulta el Aviso de Privacidad en https://checador.nesauratech.com/privacidad y los Términos y Condiciones en https://checador.nesauratech.com/terminos.

## 9. Soporte
Si tienes un problema que no puedes resolver con este manual, escribe a **soporte.nesauratech@gmail.com**.

**Horario de atención:** de lunes a viernes, de 8:00 a. m. a 6:00 p. m., excepto días festivos.

Al escribir, incluye tu nombre, tu empresa, qué estabas haciendo y, si puedes, una captura de pantalla del mensaje que viste.
