import type { LegalDoc } from "./types";

// Generado a partir del documento legal entregado por el dueño (12-dic-2026).
export const avisoPrivacidad: LegalDoc = {
  title: "Aviso de Privacidad Integral",
  intro: ["NESAURA TECH", "Checador de Entrada Digital", "Versión 1.3 · 26 de diciembre de 2026"],
  blocks: [
    {
      t: "h2",
      text: "1. Identidad y domicilio del responsable",
    },
    {
      t: "p",
      text: "Abraham Moisés Gaytán Ramírez, persona física que opera comercialmente bajo el nombre NesAura Tech, con domicilio en Manuel Rubio 203, colonia León 2, CP 37408, León, Guanajuato, México (en adelante, “NesAura Tech”), es responsable del tratamiento de los datos personales que recaba directamente para administrar la relación comercial, crear y gestionar cuentas de acceso de sus clientes, atender solicitudes de soporte y cumplir las obligaciones que le correspondan como proveedor del servicio.",
    },
    {
      t: "p",
      text: "Para el tratamiento de los datos personales de los colaboradores que el Cliente incorpora al Checador de Entrada Digital, la empresa cliente es la responsable de decidir las finalidades y medios de dicho tratamiento; NesAura Tech actúa como encargado y trata esos datos por instrucciones documentadas del Cliente, conforme al contrato de servicio y al anexo de tratamiento de datos.",
    },
    {
      t: "p",
      text: "Medio de contacto para privacidad y derechos ARCO: privacidad@nesauratech.com. Sitio web: https://nesauratech.com.",
    },
    {
      t: "h2",
      text: "2. Datos personales tratados",
    },
    {
      t: "p",
      text: "Según las funciones habilitadas y la configuración del Cliente, el servicio puede tratar:",
    },
    {
      t: "ul",
      items: [
        "Datos de identificación y cuenta: nombre completo, correo electrónico, clave o identificador de colaborador, rol, sucursal asignada y credenciales de acceso, así como la Clave Única de Registro de Población (CURP) y el puesto cuando el Cliente los captura para su registro de jornada. Las contraseñas se administran mediante el servicio de autenticación y no se almacenan en texto legible.",
        "Datos laborales y de asistencia: tipo de movimiento (entrada, inicio o fin de descanso, salida), fecha y hora asignadas por el servidor, zona horaria, método de registro (GPS, QR o ambos), origen del registro (en línea, alterno o manual), modalidad de trabajo (presencial, híbrida o teletrabajo) y días de teletrabajo, horas trabajadas, ordinarias y extraordinarias calculadas a partir de los registros, incidencias, ausencias, permisos, motivos y notas.",
        "Solicitudes de corrección y registros alternos: aclaraciones, anulaciones o registros faltantes que pide el colaborador, su motivo, quién los resolvió y con qué respuesta; y los movimientos que un administrador o supervisor captura después por falta de red, de energía o falla del dispositivo, con la hora original, el motivo y la persona que los capturó.",
        "Datos de geolocalización: latitud, longitud, precisión y distancia respecto de la sucursal, únicamente al intentar registrar asistencia mediante GPS, de acuerdo con la configuración y permisos del dispositivo. En los días de teletrabajo no se solicita ni se guarda la ubicación. El sistema no realiza rastreo continuo ni en segundo plano.",
        "Datos de comisiones: cuando el Cliente asigna una comisión a un colaborador (trabajo fuera de su sucursal), se registran el nombre y las coordenadas del destino, el radio permitido, la zona horaria, las fechas, notas opcionales, la persona que la creó y, en su caso, su cancelación con motivo. Durante la comisión, la ubicación se valida contra el destino únicamente al registrar; no se rastrea el recorrido. El administrador o supervisor puede compartir los datos de la comisión por WhatsApp mediante un enlace; la aplicación no envía el mensaje por sí misma.",
        "Datos derivados del QR: identificador del código vigente de la sucursal leído al registrar asistencia. La cámara del dispositivo se utiliza para leer el QR; no se guardan ni transmiten fotografías o videos.",
        "Datos de seguridad y auditoría: intentos rechazados, motivo del rechazo, precisión y distancia (sin conservar coordenadas en esos intentos), cambios, correcciones, anulaciones, usuario que los realiza y fecha, así como la bitácora de descargas del registro de jornada (quién lo descargó, cuándo, en qué formato y de qué periodo).",
        "Datos de la empresa cliente: nombre comercial, razón social, Registro Federal de Contribuyentes (RFC) y registro patronal, que se incluyen en el registro de jornada.",
        "Datos de ausencias y documentos adjuntos: cuando la función esté habilitada, el colaborador o la empresa puede cargar comprobantes PDF. Estos documentos podrían contener datos personales sensibles, incluidos datos de salud.",
      ],
    },
    {
      t: "h2",
      text: "3. Datos personales sensibles",
    },
    {
      t: "p",
      text: "El módulo de comprobantes PDF está habilitado. Los comprobantes médicos o documentos adjuntos a solicitudes de ausencia pueden contener datos personales sensibles relativos a la salud. El Cliente debe determinar la base jurídica aplicable, informar previamente a las personas titulares y obtener el consentimiento expreso y por escrito cuando lo exija la legislación. El Cliente deberá limitar los documentos solicitados a lo estrictamente necesario y restringir su consulta al personal autorizado. NesAura Tech los tratará únicamente por cuenta e instrucciones del Cliente.",
    },
    {
      t: "h2",
      text: "4. Finalidades del tratamiento",
    },
    {
      t: "p",
      text: "Finalidades necesarias para prestar el servicio:",
    },
    {
      t: "ol",
      items: [
        "Crear, autenticar, administrar y proteger cuentas de administradores, supervisores y colaboradores.",
        "Registrar y consultar entradas, descansos y salidas, con fecha y hora del servidor.",
        "Validar que el registro se realice en la sucursal o geocerca autorizada, o en el destino de una comisión vigente, mediante GPS, QR o ambos, según la configuración del Cliente.",
        "Mostrar al colaborador sus propios registros y permitir que los perfiles autorizados del Cliente consulten la asistencia de su organización. El administrador consulta y edita la ficha de los colaboradores, incluida la CURP; el supervisor solo puede consultarla, sin modificarla, respecto del personal de las sucursales a su cargo.",
        "Gestionar incidencias, ausencias, permisos, correcciones y comprobantes cuando estas funciones estén habilitadas.",
        "Generar reportes y exportaciones para el Cliente, incluido el registro electrónico de la jornada laboral con los datos de identificación del colaborador (nombre, CURP y puesto), para que el Cliente cumpla sus obligaciones laborales y, en su caso, lo presente ante la autoridad competente.",
        "Atender las solicitudes de corrección de los colaboradores y documentar los registros alternos, conservando su trazabilidad.",
        "Enviar invitaciones, confirmaciones y comunicaciones operativas, así como recuperación de contraseña.",
        "Prevenir accesos no autorizados, investigar incidencias de seguridad y mantener la integridad de los registros.",
      ],
    },
    {
      t: "p",
      text: "No se utilizarán los datos de colaboradores para publicidad propia, venta de bases de datos ni finalidades comerciales ajenas a la prestación del servicio. Cualquier finalidad adicional requerirá información previa y, cuando proceda, el consentimiento correspondiente.",
    },
    {
      t: "h2",
      text: "5. Obtención de los datos",
    },
    {
      t: "p",
      text: "Los datos pueden ser proporcionados por el Cliente al dar de alta a sus colaboradores, de forma individual o mediante la carga de una lista; por la persona usuaria al aceptar una invitación, crear sus credenciales o realizar un registro de asistencia; o generarse automáticamente por el sistema durante el uso del servicio.",
    },
    {
      t: "h2",
      text: "6. Uso de cámara y ubicación",
    },
    {
      t: "p",
      text: "La cámara se solicita exclusivamente para escanear el código QR. La aplicación no conserva fotografías ni videos ni los envía a los servidores de NesAura Tech. La ubicación se solicita al realizar un registro que requiera GPS y se utiliza para validar la geocerca. Durante una comisión vigente, la ubicación se compara con el destino de la comisión. En los días de teletrabajo asignados por el Cliente, el registro no solicita ubicación ni código QR. No existe seguimiento continuo ni ubicación en segundo plano. La persona usuaria puede administrar los permisos desde la configuración de su dispositivo; si desactiva un permiso requerido por el método configurado, el registro correspondiente podría no completarse.",
    },
    {
      t: "h2",
      text: "7. Encargados, proveedores y transferencias",
    },
    {
      t: "p",
      text: "Para operar el servicio se utilizan proveedores tecnológicos que pueden procesar datos por cuenta de NesAura Tech o del Cliente, según el flujo: Supabase (base de datos, autenticación y almacenamiento de archivos; proyecto de producción identificado en región us-east-1, Estados Unidos), Vercel (alojamiento y despliegue de la aplicación), Resend (envío de invitaciones y recuperación de contraseña), Cloudflare (DNS y servicios asociados al dominio), Netlify (alojamiento del sitio informativo nesauratech.com), Google (correo electrónico del canal de soporte) y OpenStreetMap, mediante su servicio de búsqueda Nominatim (búsqueda de direcciones al configurar el destino de una comisión: se le envía únicamente el texto de la dirección o lugar que escribe el administrador o supervisor, sin datos de colaboradores ni del dispositivo de la persona usuaria) y Sentry (Functional Software, Inc.; registro de errores técnicos de la aplicación, con servidores en Estados Unidos: antes del envío se ocultan correos, tokens, CURP, RFC y coordenadas, y no se envían cookies, encabezados, dirección IP ni datos de la persona usuaria).",
    },
    {
      t: "p",
      text: "NesAura Tech no vende datos personales ni los comparte con terceros para que estos los utilicen con fines publicitarios propios. Los datos de una empresa no son accesibles a otra. El Cliente, como responsable, decide si entrega el registro de jornada a la autoridad laboral o a otros terceros; la aplicación no lo envía por sí misma.",
    },
    {
      t: "h2",
      text: "8. Conservación y eliminación",
    },
    {
      t: "p",
      text: "Los datos se conservarán durante el tiempo necesario para prestar el servicio, cumplir las instrucciones del Cliente y atender obligaciones legales aplicables. El Cliente deberá definir los plazos de conservación de sus registros laborales y documentales. Al terminar la suscripción, se aplicará el procedimiento de exportación, devolución, bloqueo y/o supresión acordado en el contrato de servicio y el anexo de tratamiento.",
    },
    {
      t: "p",
      text: "Al cancelar la suscripción, el Cliente puede solicitar la exportación de sus datos. NesAura Tech suprime los datos del Cliente de la base de datos y del almacenamiento de archivos con efecto menor a 12 horas posteriores a la solicitud de cancelación. Las copias de respaldo que conserve el proveedor se eliminan conforme a su ciclo de rotación y, mientras existan, permanecen bloqueadas y sin uso, salvo obligación legal de conservación.",
    },
    {
      t: "h2",
      text: "9. Derechos ARCO y revocación",
    },
    {
      t: "p",
      text: "Las personas titulares pueden solicitar acceso, rectificación, cancelación u oposición (derechos ARCO), así como revocar el consentimiento u oponerse al tratamiento en los casos previstos por la ley. Las solicitudes relativas a datos de colaboradores deberán dirigirse principalmente a la empresa que los incorporó al sistema, en su carácter de responsable. Si se reciben en NesAura Tech, se canalizarán al Cliente correspondiente y se prestará la asistencia prevista en el contrato.",
    },
    {
      t: "p",
      text: "Las solicitudes relativas a datos cuyo responsable sea NesAura Tech pueden enviarse a privacidad@nesauratech.com, indicando nombre de la persona solicitante, medio para recibir respuesta, derecho que desea ejercer, descripción clara de los datos y documentos que acrediten identidad y, en su caso, representación. No se solicitarán documentos excesivos. Los plazos y requisitos de respuesta se atenderán conforme a la legislación vigente.",
    },
    {
      t: "h2",
      text: "10. Seguridad y confidencialidad",
    },
    {
      t: "p",
      text: "El servicio contempla controles de separación de información por empresa, validación de reglas de registro en el servidor, conexión HTTPS, control de acceso por roles y bitácoras de cambios y de descargas del registro de jornada. Dentro de la aplicación, la CURP solo la consultan el administrador y el supervisor a cargo de la persona colaboradora. Los archivos PDF se alojan en almacenamiento privado con permisos. Estas medidas no eliminan todo riesgo. NesAura Tech y el Cliente deberán mantener medidas administrativas, técnicas y físicas proporcionales al riesgo, controlar accesos y guardar confidencialidad.",
    },
    {
      t: "h2",
      text: "11. Cookies y almacenamiento local",
    },
    {
      t: "p",
      text: "La aplicación utiliza almacenamiento técnico necesario para mantener la sesión y recursos de la aplicación instalable (por ejemplo, íconos y soporte de la aplicación). La aplicación no utiliza cookies publicitarias ni herramientas de analítica o seguimiento.",
    },
    {
      t: "h2",
      text: "12. Cambios al aviso",
    },
    {
      t: "p",
      text: "Las modificaciones se publicarán en https://checador.nesauratech.com/privacidad y, cuando corresponda, se comunicarán por correo electrónico o mediante un aviso dentro de la plataforma. Fecha de última actualización: 26/12/2026",
    },
    {
      t: "h2",
      text: "13. Autoridad competente",
    },
    {
      t: "p",
      text: "La persona titular que considere vulnerado su derecho a la protección de datos personales podrá acudir ante la Secretaría Anticorrupción y Buen Gobierno, autoridad en materia de protección de datos personales en posesión de particulares conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares vigente.",
    },
    {
      t: "h2",
      text: "14. Alcance de este aviso",
    },
    {
      t: "p",
      text: "Este aviso se refiere al Checador de Entrada Digital. Los datos de prospectos, clientes empresariales, facturación, contacto comercial y otros productos de NesAura Tech podrán requerir avisos o apartados adicionales, según las operaciones efectivamente realizadas.",
    },
  ],
};
