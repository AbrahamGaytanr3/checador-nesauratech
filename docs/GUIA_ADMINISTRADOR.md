# Manual del administrador y supervisor — Checador Digital NesAura

> Versión del 12 de diciembre de 2026. Las capturas de panel, sucursales, horarios, incidencias, ausencias, festivos, comisiones y pantalla QR son reales, con nombres, direcciones y códigos QR difuminados. Las que llevan una franja amarilla (personal, configuración, reportes y vista de supervisor) son **ilustraciones con datos de ejemplo** (empresa y personas ficticias) y se sustituirán por capturas reales. Falta validar la instalación en iPhone.

Sitio: https://checador.nesauratech.com

## 1. Roles: quién puede qué
| | Colaborador | Supervisor | Administrador |
|---|---|---|---|
| Registrar su asistencia, ver su historial y pedir ausencias | ✅ | ✅ (si se registra como colaborador) | ✅ (si se registra como colaborador) |
| Panel, Incidencias, Ausencias, Comisiones, Festivos, Reportes, Pantalla QR | — | ✅ **solo su alcance** | ✅ toda la empresa |
| Corregir registros (anular o agregar) | — | ✅ su alcance | ✅ |
| Agregar colaboradores, invitar, dar roles y dar de baja | — | — | ✅ |
| Sucursales, Horarios, Configuración y Auditoría | — | Horarios y Sucursales en consulta; **sin** Configuración ni Auditoría | ✅ |

El **alcance** de un supervisor es toda la empresa o solo una sucursal; se define en la ficha de la persona. Cada empresa solo ve sus propios datos.

![Panel de control de un supervisor de la sucursal Matriz León](capturas/manual/ejemplo/supervisor-panel.png)

## 2. Alta de la empresa (por invitación)
En el Checador Digital **no hay registro público**: NesAura Tech da de alta cada empresa.

1. NesAura Tech te envía una **invitación por correo** (asunto «Te invitaron al Checador Digital»). La invitación vence en **24 horas**; si venció, pídela de nuevo.
2. Pulsa el enlace, **crea tu contraseña** (mínimo 10 caracteres) e inicia sesión.
3. En «Registra tu empresa» captura el **nombre de la empresa**, tu **primera sucursal** y su **zona horaria**, y pulsa «Crear empresa». Quedas como **administrador**.

Si alguien entra a «Registro» en el sitio, verá que el alta es por invitación y que debe solicitarla a NesAura Tech.

## 3. Configuración inicial (en este orden)
1. **Configuración** (solo administrador): nombre comercial, razón social (opcional) y **zona horaria predeterminada** de la empresa. Aquí también están las **reglas de registro**: método por defecto (GPS, QR o GPS + QR), **vigencia del código QR** (15 a 3600 s), **precisión máxima de GPS** (5 a 1000 m: si el celular reporta peor precisión, se rechaza) y **tolerancia de geocerca** (0 a 500 m: margen que se suma al radio para compensar el error normal del GPS).
2. **Sucursales:** crea cada una con su nombre, dirección (opcional), **zona horaria** (si no eliges, usa la de la empresa) y **método de registro** (si no eliges, usa el de la empresa).
   - **Geocerca:** el área donde se permite registrar con GPS: **latitud y longitud del centro** y un **radio** de 10 a 5000 m. Puedes usar «Usar mi ubicación actual» estando en el sitio y «Ver en mapa» para comprobarla. Sin geocerca, los registros con GPS se rechazan.
3. **Horarios:** nombre, sucursal (o «Todas»), entrada, salida, descanso en minutos, **tolerancia** en minutos (después cuenta como retardo) y días laborales. Los **turnos que cruzan medianoche** están soportados. Para dejar de usar un horario, usa «Terminar vigencia» (indica el último día).
4. **Personal:** «Agregar colaborador» (número de empleado, nombre completo, correo y sucursal). Después, en su ficha, **Acceso → Enviar invitación**; si no la usó o venció, **Reenviar invitación**. Asigna su **horario** (fecha «Desde» y, si quieres, «Hasta»; las vigencias no se pueden encimar). Hay un límite de colaboradores según el plan.
5. **Roles:** en la ficha elige **Colaborador**, **Supervisor** (de toda la empresa o de una sucursal) o **Administrador**. Siempre debe quedar al menos un administrador.
6. **Festivos:** los oficiales de México (Ley Federal del Trabajo, art. 74) ya vienen calculados por año; agrega **festivos propios** para toda la empresa o una sucursal.
7. **Si tú también vas a checar:** en Personal usa «Registrarme como colaborador» (número de empleado y sucursal). Tu rol no cambia y verás «Mi checador» y «Mis ausencias» en tu menú.

En la lista de Personal, la columna **Cuenta** muestra: *Sin invitar*, *Invitado*, *Activo* o *Desactivado*. Dar de baja a alguien es **lógico**: no se borra ningún registro de asistencia.

![Personal](capturas/manual/ejemplo/admin-personal.png)

![Agregar colaborador](capturas/manual/ejemplo/admin-personal-nuevo.png)

![Sucursales](capturas/manual/real/admin-sucursales.png)

![Horarios](capturas/manual/real/admin-horarios.png)

![Configuración](capturas/manual/ejemplo/admin-configuracion.png)

![Festivos](capturas/manual/real/admin-festivos.png)

## 4. Operación diaria

![Panel de control del administrador](capturas/manual/real/admin-panel.png)
- **Panel:** elige sucursal y día. Muestra quién ya entró, quién está en descanso, **retardos**, jornadas abiertas, quién **no ha registrado** (solo si tenía horario y no hay festivo ni ausencia aprobada) y las entradas **fuera de horario** (se marcan, pero no cuentan como retardo). Incluye la gráfica de asistencia de la semana. Se actualiza solo.
- **Pantalla QR** (si usas QR): vincula la tableta de recepción **sin iniciar sesión en ella**. En «Pantalla QR» pulsa **Vincular una pantalla**, elige la sucursal, ponle un nombre y se muestra un **código de 10 caracteres** (vale 15 minutos y se usa una sola vez). En la tableta abre `/pantalla-qr`, escribe el código y pulsa **Pantalla completa**; desactiva el apagado automático de pantalla. El código QR **cambia solo** y la tableta solo puede pedir el QR de su sucursal. Si se pierde o la cambias, **revócala** en la lista: deja de funcionar y sus códigos vigentes se invalidan. Puedes vincular hasta 10 pantallas por sucursal. (Mostrar el QR desde tu propia sesión, con «Modo pantalla completa», sigue disponible.)

![Pantalla QR](capturas/manual/real/admin-pantalla-qr.png)
- **Incidencias:** los **retardos**, las **faltas (sin entrada)** y las jornadas **sin salida** se generan solas. Pulsa **Atender** para resolver o descartar con una nota (mínimo 5 caracteres).

![Incidencias](capturas/manual/real/admin-incidencias.png)
- **Correcciones:** en la ficha del colaborador puedes **Anular** un registro o **Agregar registro manual** (hora local de la sucursal, no futura). Siempre con un **motivo de al menos 10 caracteres**. **Nunca se borra nada**: el registro anulado queda marcado y todo queda en **Auditoría**.
- **Ausencias:** aprueba o rechaza las solicitudes (vacaciones, permisos con o sin goce, incapacidades) o **regístralas directamente** (también falta injustificada), con PDF opcional para incapacidad. Un día con ausencia aprobada o festivo **no genera falta**. No puedes resolver tu propia solicitud.

![Ausencias](capturas/manual/real/admin-ausencias.png)

## 5. Reportes y auditoría
- **Reportes:** elige el periodo (**máximo 92 días**), sucursal o persona y pulsa «Generar». Descarga **Excel** (tres hojas: asistencia diaria con las columnas «Fuera de horario» y «En comisión», resumen con los días en comisión, y ausencias y festivos) o **CSV**. Si el reporte supera el límite de filas, avisa que está incompleto: acota el periodo.

![Reportes](capturas/manual/ejemplo/admin-reportes.png)
- **Auditoría** (solo administrador): quién cambió qué y cuándo. Los registros no se pueden editar ni borrar.

## 6. Comisiones (personal que trabaja fuera de su sucursal)
Una **comisión** asigna a un colaborador un **destino** (punto en el mapa y radio), una **zona horaria** y unas **fechas**. Sirve para quien viaja a otra ciudad o estado y debe registrar **al llegar**.

### Reglas (confirmadas)
- **Mientras la comisión esté vigente, toda entrada, descanso y salida se valida contra el destino**, con **GPS únicamente**. **No se exige el QR** de la sucursal.
- **La llegada es la primera entrada registrada dentro del destino.** No hay un botón aparte de «llegada».
- **El colaborador no puede registrar en su sucursal habitual** mientras dure la comisión. Si debe volver antes, **cancela la comisión**.
- La hora de sus registros es la de la **zona horaria de la comisión**. Los retardos se siguen calculando con el horario y la zona de su sucursal.
- **Sin rastreo:** no se sigue al colaborador por el camino. Solo se guarda la ubicación en el momento de registrar, como siempre.
- Un colaborador **no puede tener dos comisiones activas que se traslapen**. Máximo **121 días** por comisión. El **administrador** crea comisiones para cualquier colaborador; el **supervisor**, solo para quienes están en su alcance.

### Crear una comisión
1. Entra a **Comisiones** y pulsa **Nueva comisión**.
2. Elige el **colaborador**.
3. Escribe el **nombre del destino** (3 a 80 caracteres; por ejemplo «Obra Tijuana»).
4. Indica **dónde es el destino**, como te quede más fácil: escribe la **dirección o el lugar** en «Buscar el destino» y pulsa **Buscar** (elige el resultado correcto de la lista); **pega un enlace largo de Google Maps** o las **coordenadas** («19.4326, -99.1332»); o pulsa **Usar mi ubicación actual** si estás ahí. Se llenan solos latitud y longitud, y el nombre se sugiere si lo dejaste vacío. Revisa siempre el punto con «Ver en mapa».
5. Define el **radio** (10 a 5000 m; propuesto: 150 m). Estar dentro de ese radio, más la tolerancia de la empresa, permite registrar.
6. Elige la **zona horaria del destino** y las fechas **Del** y **Al (incluido)**. Puedes agregar notas.
7. Pulsa **Crear comisión**. Desde su fecha de inicio, el colaborador registra en el destino.

Después de crearla puedes **editar las fechas** y **cambiar o quitar el turno especial**; si el destino o el colaborador están mal, **cancélala** y crea otra.

![Formulario Nueva comisión](capturas/manual/real/admin-comisiones-nueva.png)

### Seguimiento
La lista muestra a cada colaborador, destino, fechas y estado: **Programada**, **En curso**, **Terminada** o **Cancelada**. En las que ya empezaron verás **«Llegada registrada»** o **«Sin llegada»**. Usa el filtro «Mostrar» para ver vigentes, terminadas o canceladas.

![Lista de comisiones](capturas/manual/real/admin-comisiones.png)

### Compartir por WhatsApp
**Compartir por WhatsApp** abre WhatsApp con un mensaje listo: colaborador, destino, fechas, enlace al mapa y la dirección de la app. **Solo comparte texto; no envía nada solo y el enlace no da acceso** (hay que iniciar sesión).

### Editar fechas
**Editar fechas** (en comisiones vigentes o programadas) permite **extender o acortar** los días. Pide un **motivo de al menos 10 caracteres**, que queda en la auditoría junto con quién y cuándo lo cambió. Reglas: los días que **ya tienen registros** no se pueden quitar; no se puede mover el inicio al pasado ni dejar la comisión terminada; y no puede traslaparse con otra comisión vigente del mismo colaborador. Una comisión cancelada o terminada ya no se edita.

![Editar fechas de la comisión](capturas/manual/real/admin-comisiones-editar-fechas.png)

### Turno especial
Al crear la comisión puedes marcar **«Usar un turno especial durante la comisión»** y escribir entrada, salida, descanso, tolerancia y **los días que trabaja** (por ejemplo, incluir o no el sábado). También puedes ponerlo, **cambiarlo o quitarlo** después con los botones **Turno especial / Cambiar turno / Quitar turno** de la lista. El turno rige **solo durante las fechas de la comisión**; al terminar, el colaborador vuelve a su horario de siempre. Reportes, incidencias y ausencias lo usan igual que cualquier horario. Si la comisión **ya empezó**, el turno aplica **desde hoy** y los días pasados conservan el horario que tenían. Si cambias las fechas de la comisión, el turno se ajusta solo; si la cancelas o quitas el turno, el horario anterior se restaura. El turno especial **no aparece en Horarios** (se administra desde Comisiones). Si el horario actual del colaborador está desactivado, primero reactívalo o asígnale otro.

![Turno especial en el formulario de la comisión](capturas/manual/real/admin-comisiones-turno.png)

![Cambiar el turno especial de una comisión](capturas/manual/real/admin-comisiones-cambiar-turno.png)

### Cancelar
**Cancelar** pide un **motivo de al menos 10 caracteres** y queda en la auditoría. El colaborador vuelve a registrar en su sucursal. **Los registros ya hechos en la comisión se conservan.**

### Qué hacer si no puede registrar en el destino
- Mensaje «fuera del destino»: pídele que se acerque, o revisa que el punto y el radio sean correctos (cancela y crea otra si hay que ajustarlos).
- «Precisión insuficiente»: que salga a un lugar abierto.
- Sin señal: la app no guarda nada en silencio. Si no pudo registrar a tiempo, **agrega un registro manual** con motivo desde su ficha.

### Limitaciones actuales
- Los **reportes y el Excel** marcan las jornadas cuya **entrada** se registró en comisión (columna «En comisión» con el destino y «Días en comisión» en el resumen). Si una jornada empieza en la sucursal y termina ya en comisión, no se marca.
- **No hay recorrido** del viaje, puntos de control ni registro sin conexión (segunda entrega, sin empezar).
- No hay selector de punto en un mapa dibujado: el destino se busca por dirección, se pega un enlace largo de Google Maps o las coordenadas, o se toma la ubicación actual. Los enlaces de Google Maps (también los cortos, tipo maps.app.goo.gl) y las coordenadas dan el punto **exacto**. La búsqueda por dirección cubre México y usa datos de © OpenStreetMap contributors; si no encuentra la dirección completa, la va simplificando (sin colonia ni código postal) y te avisa cuando el resultado es **aproximado** porque el mapa no tiene el número exacto. En ese caso, en Google Maps toca y mantén el punto, copia las coordenadas o comparte el enlace, y pégalo en la caja.

## 7. Seguridad y buenas prácticas
- Usa contraseñas únicas (mínimo 10 caracteres) y no compartas tu cuenta de administrador.
- Da de baja a quien deje la empresa desde **Personal**.
- Revisa cada mañana el Panel e Incidencias durante las primeras semanas; si hay muchos rechazos por «fuera del área» o «ubicación imprecisa», ajusta el radio, la tolerancia o la precisión máxima.
- Cuando alguien reporta que no le llega un correo (invitación o contraseña), revisa spam y reenvía la invitación; los enlaces de contraseña deben abrirse en el mismo navegador donde se pidieron.

## 8. Soporte
Si tienes un problema que no puedes resolver con este manual o con tu equipo, escribe a **soporte.nesauratech@gmail.com**.

**Horario de atención:** de lunes a viernes, de 8:00 a. m. a 6:00 p. m., excepto días festivos.

Al escribir, incluye tu nombre, tu empresa, qué estabas haciendo y, si puedes, una captura de pantalla del mensaje que viste.

Para los colaboradores: ellos escriben al mismo correo o te consultan a ti primero, según como lo organice tu empresa.
