# Lineamientos visuales

Referencia aprobada: maqueta azul/blanco de tres pantallas (asistencia, resumen del administrador, reporte de asistencia). Se toma como **estilo**, no como copia: los textos, íconos y componentes son propios de NesAura Tech.

## Paleta (propuesta, ajustable)

| Uso | Color |
|---|---|
| Primario (botones, encabezados móviles) | `#1565C0` |
| Primario oscuro (sidebar, navegación) | `#0D3B66` |
| Primario claro (fondos de tarjeta destacados) | `#E3F0FC` |
| Fondo general | `#F5F8FC` |
| Superficie | `#FFFFFF` |
| Texto principal / secundario | `#0F172A` / `#64748B` |
| Éxito / Advertencia / Error | `#15803D` / `#B45309` / `#B91C1C` |

Define estos valores como tokens con `@theme` en `src/app/globals.css` (Tailwind 4), por ejemplo `--color-primary`, `--color-primary-dark`. No uses colores sueltos en componentes.

## Tipografía y forma

- Fuente: Inter (o la del sistema). Reloj del checador: 40–48 px, tabular-nums.
- Tarjetas blancas, `rounded-2xl`, sombra suave. Espaciado generoso.
- Botón de registro: circular, mínimo 160 px de diámetro en móvil, con ícono y texto del movimiento (“Registrar entrada”).
- Objetivos táctiles ≥ 44 px.

## Colaborador (móvil, PWA)

- Encabezado azul con nombre de la sucursal y método activo (GPS / QR / GPS + QR).
- Reloj grande con fecha en español (`miércoles, 27 de noviembre`), hora de la sucursal.
- Estado actual en texto + ícono: “Sin entrada registrada”, “Trabajando desde 08:02”, “En descanso”.
- Botón principal = única acción permitida más probable; acción secundaria (p. ej. descanso) como botón de contorno.
- Navegación inferior: Inicio · Historial · Perfil.

## Administrador (escritorio y tableta)

- Sidebar azul oscuro: Panel, Personal, Sucursales, Horarios, Configuración, Incidencias, Reportes, Pantalla QR.
- Panel: tarjetas de indicadores (Personal activo, Presentes, Retardos, Incidencias abiertas), tabla del día (Colaborador | Horario | Entrada | Estado | Método | Acción), gráfica semanal simple.
- Selector de sucursal visible en la barra superior.

## Mensajes (Doc 04)

Usa los mensajes que devuelve el servidor. Textos base: “Asistencia registrada a las [hora]”, “No se pudo registrar: estás fuera del área autorizada.”, “El código no es válido o ya venció. Solicita uno vigente.”, “Activa el permiso de ubicación para continuar.”, “Este movimiento ya fue registrado.”, “No se pudo confirmar el registro. Intenta nuevamente cuando tengas conexión.”, “No es posible realizar este movimiento con el estado actual.”

## Accesibilidad

Contraste AA, estados con ícono + texto (no solo color), etiquetas en todos los campos, foco visible, `aria-live` para el resultado del registro.
