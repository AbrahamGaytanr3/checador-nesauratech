# Revisión del paquete legal v2 (12-dic-2026)

Documentos recibidos del dueño (carpeta «Paquete_Legal_Checador_NesAura_Tech_BORRADORES_v2»): Aviso de privacidad (2 versiones), Términos y condiciones, Contrato SaaS B2B con Anexo de tratamiento de datos. **Los .docx no se copiaron al repositorio** (traen datos personales del dueño). **No se publicó nada en la app**: los documentos son borradores con notas internas y piden revisión de abogado. `/privacidad` y `/terminos` siguen mostrando «PENDIENTE de revisión legal».

Esta revisión es técnica, no jurídica: compara los documentos entre sí y con lo que hace el sistema. No sustituye al abogado.

## 1. Contradicciones entre los documentos (decide el dueño)

| # | Tema | Qué dicen | Qué hay que decidir |
|---|---|---|---|
| 1 | Prueba gratuita | Términos §7 y Contrato cláusula 3: «No se ofrece periodo de prueba gratuito». Términos §8.1 y §8.2: 30 días gratis | Si hay prueba o no; reescribir el lado que pierda |
| 2 | Precio | $299 MXN aparece como tarifa normal (Términos §7, Contrato) y como «Precio Fundador» de los primeros 12 meses (Términos §8.2; después $600) | Cuál es el precio de lista y cuál el fundador. IVA sin definir |
| 3 | Correo de contacto | Términos §1: `nesauratec@gmail.com` (sin «h»); Contrato: `nesauratech@gmail.com`; Términos §8.4 y §10: `soporte.nesauratech@gmail.com`; Aviso: `privacidad@nesauratech.com` | **Soporte resuelto el 12-dic-2026:** la dirección real es `soporte.nesauratech@gmail.com` (ya corregida en manuales y docs). Falta unificar el correo de contacto general (`nesauratec` vs `nesauratech`) |
| 4 | Nombre del prestador | «Abraham Moisés **Gaitán** Ramírez» en los 4 documentos | En el perfil y en GitHub aparece «Gaytán». Confirmar la grafía legal (INE/acta) antes de firmar nada | **Resuelto el 15-dic-2026:** el dueño confirmó «Gaytán»; ya está corregido en los textos publicados.
| 5 | Horario de soporte | Términos §10: lunes a viernes 08:00–18:00, sin «excepto festivos» (los manuales sí lo dicen); Contrato: «[PENDIENTE]» | Igualar los tres |
| 6 | Dos versiones del Aviso | Difieren en 3 puntos: formato del domicilio/CP; un «]» sobrante tras `privacidad@nesauratech.com` en la versión de nombre «..docx»; y la frase «borrado con efecto menor a 12 horas» (solo en esa misma versión) | Quedarse con una sola y corregirla |

## 2. Contra lo que hace hoy el sistema (verificado en código y base)

**Coincide:**
- Sin rastreo continuo ni en segundo plano; ubicación solo al registrar.
- Intentos rechazados sin coordenadas (`attendance_attempts` guarda motivo, precisión y distancia).
- Sin analítica ni cookies publicitarias; PDFs en almacenamiento privado.
- Límite de 10 colaboradores por defecto en el plan (`subscriptions.max_employees`).

**No coincide o falta:**
1. **«Borrado automático <12 horas al cancelar» (Aviso §8): no existe.** No hay función ni tarea de borrado por cancelación; hoy sería manual. Además `checador-prod` está en plan gratuito sin respaldos, y los PDFs de Storage no entran en respaldos. El propio Aviso dice que no se prometa hasta verificarlo. Recomendación: no publicar ese plazo; usar «a solicitud, dentro de X días» con el X que el dueño pueda cumplir, o construir y probar el borrado primero.
2. **Comisiones (etapa 11) no aparecen en ningún documento.** Datos nuevos: nombre del destino, coordenadas y radio, zona horaria, fechas, notas y quién la creó; además el botón de WhatsApp saca nombre, destino y fechas de la app por decisión del administrador. Hay que agregarlos al Aviso (§2 y §4), al Anexo A (§3) y a los Términos (§4).
3. **«No hay rastreo continuo» dejaría de ser cierto** si se construye la segunda entrega (recorrido / modo viaje). Habría que reescribir Aviso, Términos y Contrato (cláusula sexta) antes de activarla.
4. **Autoridad (Aviso §13, pendiente):** desde el 21-mar-2025 rige una nueva LFPDPPP y la autoridad en la materia es la Secretaría Anticorrupción y Buen Gobierno (el INAI desapareció). Fuentes: [KPMG](https://kpmg.com/mx/es/tendencias/2025/04/flash-nueva-ley-federal-de-proteccion-de-datos-personales-en-posesion-de-los-particulares.html), [Garrigues](https://www.garrigues.com/es_ES/noticia/mexico-nueva-ley-federal-proteccion-datos-personales-posesion-particulares-introduce) y el [texto de la ley](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf). El abogado debe confirmar el apartado y que los demás términos (consentimiento, encargado, transferencias) sigan la ley nueva.
5. **Proveedores:** faltan Gmail/Google (canal de soporte), Netlify (aloja nesauratech.com, donde el Aviso dice publicarse: `/privacidad`) y Sentry si se activa (hoy en pausa). Vercel dice «región por confirmar».
6. **Dónde se publica:** el Aviso apunta a `https://nesauratech.com/privacidad` (sitio en Netlify), pero el pie de la app enlaza a `/privacidad` y `/terminos` de la propia app. Decidir una sola dirección.

## 3. Lo que sigue abierto (no se puede cerrar sin dueño o abogado)

- Anexo A §10: formato de exportación, plazo de supresión y ciclo de respaldos (`[PENDIENTE]`).
- Contrato: carátula con datos del cliente, vigencia, fecha de pago, jurisdicción (cláusula 14), límites de responsabilidad (cláusula 11 y Términos §14).
- Comprobantes médicos (PDF): el Anexo recomienda deshabilitarlos hasta tener consentimiento y controles; hoy están habilitados en la app. Decisión del dueño con el abogado.
- Texto definitivo del Aviso corto y del consentimiento para colaboradores.
