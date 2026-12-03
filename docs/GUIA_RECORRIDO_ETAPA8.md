# Guía de recorrido — Etapa 8 (ausencias, permisos y festivos)

Objetivo: comprobar con usuarios reales lo que hasta ahora solo está probado con SQL y pruebas automáticas. Tiempo estimado: 40 a 60 minutos. Usa solo el proyecto de pruebas (`checador-dev`).

Anota en cada paso ✅ o ❌ y, si falla, una captura y el mensaje exacto. Con eso lo corregimos.

## 0. Antes de empezar

| Qué | Detalle |
|---|---|
| Sitio | https://checador-nesauratech.vercel.app |
| Cuentas necesarias | 1 administrador, 1 supervisor de una sucursal, 2 colaboradores (uno de esa sucursal y otro de otra) |
| Correos | Usa correos que controles. Sin SMTP propio, Supabase solo envía a miembros del equipo del proyecto: si una invitación no llega, agrega ese correo al equipo o desactiva «Confirm email» temporalmente en `checador-dev` |
| Archivos | 1 PDF pequeño (menos de 1 MB), 1 PDF de más de 5 MB y 1 imagen renombrada a `.pdf` |
| Dispositivos | Administrador y supervisor en computadora. Colaborador en tu celular |

### Preparar las cuentas
1. Abre `/registro` y crea la empresa de prueba con el correo del administrador. Confirma el correo y completa el alta.
2. En `/sucursales` crea dos sucursales: **Centro** y **Norte** (con método GPS o QR, como prefieras).
3. En `/personal/nuevo` invita a: Colaborador 1 (Centro), Colaborador 2 (Norte) y Supervisor (Centro). A cada uno acepta la invitación desde su correo y crea su contraseña.
4. En la ficha del supervisor, asígnale el rol **Supervisor** limitado a **Centro**.
5. En `/horarios` crea un horario lunes a viernes 08:00–16:00 y asígnalo a los dos colaboradores.

## 1. Festivos (administrador)

1. Abre **Festivos**. Revisa que el año actual muestre 7 festivos oficiales (en 2026: 1 ene, 2 feb, 16 mar, 1 may, 16 sep, 16 nov, 25 dic).
2. Cambia a 2030: debe aparecer además el **1 de octubre**.
3. Pulsa **Agregar festivo**: toda la empresa, una fecha futura entre semana, nombre «Aniversario de la empresa». Debe aparecer en «Festivos propios».
4. Intenta agregar de nuevo la misma fecha → debe rechazarlo con un mensaje claro.
5. Intenta agregar una fecha oficial (p. ej. 25 de diciembre) → debe rechazarlo.
6. Agrega otro festivo solo para **Norte**.

**Como supervisor de Centro**
7. Abre **Festivos**: puedes agregar uno para **Centro**, pero no para Norte ni «Toda la empresa» (la opción no debe aparecer).
8. En la lista no debe aparecer el botón **Quitar** en los festivos de empresa ni de Norte.

## 2. Solicitud y aprobación (colaborador → supervisor)

**Como Colaborador 1, desde el celular**
1. Abre **Ausencias**. Debe verse vacío y los próximos festivos.
2. **Solicitar ausencia** → Vacación, del lunes al viernes de la próxima semana, motivo «Vacaciones de invierno». Debe quedar **Pendiente**.
3. Intenta otra solicitud que se traslape → mensaje de traslape.
4. Intenta con motivo de 3 letras → debe pedir mínimo 5.
5. Crea un permiso con goce de un solo día y **cancélalo** desde la tarjeta → queda **Cancelada**.
6. En el selector de tipo no debe existir «Falta injustificada».

**Como Supervisor de Centro**
7. Abre **Ausencias**: ves la solicitud pendiente de Colaborador 1 y **no** ves nada de Colaborador 2.
8. **Rechaza** una solicitud sin motivo → debe exigirlo. Rechaza otra con motivo «Falta personal esos días».
9. **Aprueba** la de vacaciones.

**De vuelta como Colaborador 1**
10. Ves la rechazada con la respuesta del supervisor y la aprobada como **Aprobada**.
11. No aparece botón de cancelar en la aprobada.

## 3. Incapacidad con PDF

**Como Colaborador 1**
1. Solicita **Incapacidad** de 2 días. Aparece el campo de comprobante PDF.
2. Sube la imagen renombrada a `.pdf` → debe rechazarla («debe ser un archivo PDF»).
3. Sube el PDF de más de 5 MB → debe rechazarlo por tamaño. *(Si el navegador falla antes, anótalo.)*
4. Sube el PDF pequeño → solicitud enviada. En la tarjeta aparece **Ver comprobante (PDF)** y se abre.

**Como Supervisor de Centro**
5. En **Ausencias**, abre el comprobante: debe verse el PDF.

**Privacidad (muy importante)**
6. Como **Colaborador 2**, pega en el navegador la dirección del comprobante de Colaborador 1 (`/api/ausencias/<id>/comprobante`): debe responder error, nunca el PDF.
7. Como administrador de **otra empresa** (o sin sesión), lo mismo: no debe mostrar nada.

## 4. Registro directo por la gestión

**Como Supervisor de Centro**
1. **Registrar ausencia** → Colaborador 1, **Falta injustificada**, ayer, motivo «No se presentó». Queda aprobada al instante.
2. Intenta registrar una ausencia para Colaborador 2 → no debe aparecer en la lista de colaboradores (otra sucursal).
3. Abre **Cancelar** en una ausencia aprobada: pide motivo de 5 o más caracteres.

## 5. El panel y las incidencias

1. Con Colaborador 1 de vacaciones aprobadas **hoy**, abre **Panel**: su estado debe decir «Vacación», no «Sin registro», y el indicador «Sin registro» no lo cuenta.
2. Con un festivo propio en **hoy** para Centro: los colaboradores de Centro muestran «Festivo» y los de Norte no.
3. Ahora haz que Colaborador 1 registre su **entrada** en un día de vacaciones: en el panel debe mostrar la marca «Trabajó en vacación».
4. Abre **Incidencias**: en los días de vacación, festivo o incapacidad **no** debe haber faltas. *(Las faltas automáticas se generan cada hora; si quieres verlo antes, espera a la hora siguiente al fin del turno.)*
5. Si había una falta abierta de un día que luego cubriste con una ausencia aprobada: debe aparecer descartada con la nota «Cubierta por ausencia aprobada…».

## 6. Reportes y Excel

**Como Administrador, en Reportes**
1. Elige un rango que incluya vacaciones, festivo, incapacidad y la falta injustificada. Pulsa **Generar**.
2. Revisa que existan las pestañas de asistencia diaria, resumen, incidencias y **Ausencias y festivos**.
3. En **Resumen**: columnas de días por tipo (vacaciones, permiso con/sin goce, incapacidad, faltas injustificadas, festivos, trabajó en día especial). Cuenta a mano un colaborador y compáralo.
4. En **Asistencia diaria**: la columna «Día especial» dice «Trabajó en vacación/festivo…» solo cuando corresponde.
5. Pulsa **Excel** y **ábrelo en Excel** (no en vista previa): hojas, encabezados en español, anchos y filtros automáticos. Revisa que los acentos se vean bien.
6. Pulsa **CSV** del reporte «Ausencias y festivos» y ábrelo.
7. Como **Supervisor de Centro**, genera el mismo reporte: no debe aparecer nadie de Norte.

## 7. Qué reportarme

Para cada paso con ❌: pantalla, usuario (rol), lo que hiciste, lo que esperabas y lo que pasó (captura o texto del mensaje). Si todo sale ✅, dime «recorrido completo» y marcamos como cerrados los pendientes de verificación de la etapa 8.

## Al terminar el recorrido, cierra estas casillas
- [ ] Pantallas `/ausencias`, `/festivos`, `/permisos` revisadas con sesión real
- [ ] PDF subido y descargado; terceros no lo ven
- [ ] Excel abierto en Excel con las hojas nuevas
- [ ] Panel con días especiales revisado
