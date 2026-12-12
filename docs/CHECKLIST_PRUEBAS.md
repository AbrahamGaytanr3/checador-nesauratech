# Checklist de pruebas y aceptación

Marca cada casilla solo cuando **tú** lo hayas visto funcionar o hayas visto la salida real de la prueba. “Claude dijo que funciona” no cuenta.

## Siempre, al cerrar cualquier etapa
- [ ] `npm run lint` sin errores
- [ ] `npm run typecheck` sin errores
- [ ] `npm run test` en verde (anota X/Y)
- [ ] `npm run build` exitoso
- [ ] `npm run test:db` en verde (desde etapa 3)
- [ ] Reporte de etapa con sección PENDIENTE revisada
- [ ] Sin claves reales en el repositorio
- [ ] Commit hecho

## Etapa 1 — Entorno
- [ ] La app abre en `http://localhost:3000`
- [ ] Archivos del paquete intactos
- [ ] Prueba E2E básica pasa

## Etapa 2 — Visual y navegación
- [ ] Todas las pantallas del mapa existen y abren
- [ ] Móvil: navegación inferior; escritorio: sidebar
- [ ] PWA instalable (Chrome muestra “Instalar”)
- [ ] Accesibilidad Lighthouse ≥ 90
- [ ] Datos de ejemplo concentrados en `demo-data.ts`

## Etapa 3 — Supabase
- [ ] Migración aplicada; 16 pruebas SQL pasan contra la base elegida
- [ ] Tipos generados y usados
- [ ] Service role solo en servidor

## Etapa 4A — Autenticación y empresa
- [ ] Registro de empresa → admin con panel
- [ ] Login, logout, recuperación de contraseña
- [ ] Colaborador no entra a `/panel`
- [ ] Dos empresas no ven datos entre sí

## Etapa 4B — Colaboradores y roles
- [ ] Alta de sucursal con geocerca
- [ ] Invitación por correo y activación de cuenta
- [ ] Baja lógica conserva historial; colaborador inactivo no puede registrar
- [ ] Supervisor limitado a su sucursal
- [ ] Último admin no puede quitarse el rol
- [ ] Cambios aparecen en bitácora

## Etapa 5A — GPS
- [ ] Entrada dentro de geocerca → aceptada con hora del servidor
- [ ] Fuera de geocerca → “estás fuera del área autorizada”
- [ ] Permiso denegado → instrucciones
- [ ] Segunda entrada → “Este movimiento ya fue registrado.”
- [ ] Salida sin entrada / fin de descanso sin inicio → rechazados
- [ ] Doble toque rápido → 1 solo evento
- [ ] Sin conexión → no confirma; “Reintentar” no duplica
- [ ] Tiempo de registro p95 < 3 s (anota valor)
- [ ] Probado en celular Android real: ______  iPhone real: ______

## Etapa 5B — QR y GPS + QR
- [ ] Pantalla QR se renueva sola y se puede revocar
- [ ] QR vencido / revocado / de otra sucursal → rechazado con mensaje genérico
- [ ] GPS + QR: si falla uno, no hay registro
- [ ] Lectura con cámara real en Android y iPhone

## Etapa 6A — Panel, horarios, incidencias
- [ ] Indicadores del día correctos contra datos de prueba
- [ ] Horario nocturno (22:00–06:00) funciona y se marca “cruza medianoche”
- [ ] Retardo genera incidencia
- [ ] Jornada abierta > 16 h genera `missing_check_out`
- [ ] Anular y agregar registro con motivo; visible en historial y bitácora

## Etapa 6B — Reportes
- [ ] Reporte diario cuadra con cálculo manual (incluye turno nocturno y corrección)
- [ ] Excel y CSV se descargan y abren correctamente
- [ ] Supervisor solo exporta su alcance

## Etapa 8 — Ausencias y festivos
- [ ] Colaborador solicita vacaciones; el supervisor de su sucursal las aprueba y desaparece la falta automática
- [ ] Rechazo exige motivo; el colaborador lo ve en «Mis ausencias»
- [ ] Incapacidad con PDF: lo ven el colaborador y su supervisor; otro supervisor y otro colaborador no
- [ ] Un archivo que no es PDF o pasa de 5 MB se rechaza
- [ ] Administrador agrega un festivo propio; el supervisor solo en su sucursal
- [ ] Festivos oficiales del año correctos (incluye 1 oct 2030)
- [ ] El panel muestra «Vacación/Festivo/…» en vez de «Sin registro»
- [ ] Trabajar en festivo o vacación se permite y se marca «Trabajó en …» en reportes
- [ ] Excel: hoja «Ausencias y festivos» y columnas nuevas en el resumen

## Seguridad (Etapa 7)
- [x] Matriz de acceso: 0 accesos cruzados entre empresas y alcances (caso 37)
- [x] `anon` sin acceso a ninguna tabla (caso 37d)
- [x] Service role ausente del bundle del cliente (`npm run security:secrets`)
- [x] Encabezados de seguridad (CSP, X-Frame-Options, Permissions-Policy)
- [x] `npm audit` sin vulnerabilidades altas/críticas sin justificar (2 moderadas justificadas)
- [x] Entradas malformadas → 400 sin detalles internos
- [~] Prueba de carga: 0 duplicados; p95 anotado (solo base de datos; HTTP pendiente, ver `docs/REPORTE_SEGURIDAD.md` §6)
- [~] Compatibilidad: solo emulada; Chrome Android ☐ Safari iOS ☐ Edge ☐ en dispositivo real

## Indicadores (Doc 06 §5)
| Indicador | Meta | Resultado |
|---|---|---|
| Cobertura de requerimientos RF-01…RF-15 | 100% de comprometidos | |
| Éxito de registro en pruebas | 100% de intentos válidos | |
| Duplicados aceptados | 0 | |
| Accesos cruzados entre empresas | 0 | |
| Latencia de registro p95 | < 3 s | |
| Defectos críticos abiertos | 0 | |

## Salida a piloto (Doc 06 §7)
- [ ] MVP desplegado en ambiente controlado (HTTPS) — estado 12-dic-2026: `https://checador.nesauratech.com` en producción, sin staging; márcalo tú
- [ ] Empresa piloto, sucursal y usuarios de prueba definidos — estado: **pendiente del dueño**; ficha en `docs/ALTA_EMPRESA_PILOTO.md`
- [ ] Aviso de privacidad, términos y políticas revisados (legal) — estado: **pendiente**; las páginas existen con texto provisional
- [ ] Pruebas críticas aprobadas, 0 defectos críticos — estado: 273/273 unitarias, SQL y CI en verde; falta Safari/iPhone y prueba multidispositivo
- [ ] Respaldo y restauración probados y documentados — estado: **bloqueado hasta pasar a Supabase Pro** (decisión: cuando el cliente pague)
- [ ] Procedimiento de soporte definido — estado: propuesta en `docs/ALTA_EMPRESA_PILOTO.md` §4; canal y horario definidos el 12-dic-2026 (Soporte_nesauratech@gmail.com, lunes a viernes de 8:00 a 18:00 sin festivos); tiempos de respuesta por definir
- [ ] Capacitación breve a administradores y colaboradores
