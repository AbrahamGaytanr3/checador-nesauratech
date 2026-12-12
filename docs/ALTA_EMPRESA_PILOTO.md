# Alta de la empresa piloto y plan de soporte

Corte: 12 de diciembre de 2026. Sirve para dar de alta a la primera empresa real sin improvisar. No contiene datos de ningún cliente.

> **Decisión de diseño (aprobada por el dueño el 12-dic-2026):** el prompt de la Etapa 10 pedía un «script o semilla» para crear la empresa piloto. No se hizo un script que escriba en producción: el alta usa el flujo real de la app (registro → onboarding → invitaciones), que ya está probado, y así se prueba también lo que verá el cliente. Después se corre la **verificación de solo lectura** de la sección 3. Si prefieres una semilla SQL, se hace en una etapa aparte con prueba propia.

## 1. Ficha de datos que hay que reunir antes del alta

Se llena con el cliente. Sin estos datos no se empieza.

| Dato | Para qué sirve | Valor |
|---|---|---|
| Nombre comercial y razón social | Alta de la empresa | |
| Zona horaria de cada sucursal | La hora que se muestra y los turnos nocturnos | |
| Sucursales (nombre y dirección) | Una geocerca por sucursal | |
| Coordenadas y radio de la geocerca de cada sucursal (m) | Validación GPS; ver nota abajo | |
| Método de registro por sucursal: GPS, QR o GPS + QR | Regla RN-09 (sucursal, y si no tiene, empresa) | |
| ¿Hay tablet fija para mostrar el QR? | Solo si usan QR | |
| Horarios: entrada, salida, días, tolerancia en minutos y si cruzan medianoche | Retardos, fuera de horario y faltas | |
| Lista de colaboradores: nombre, correo, sucursal, horario | Invitaciones | |
| Supervisores y su alcance (toda la empresa o una sucursal) | Permisos | |
| Correo del administrador de la empresa | Primer usuario | |
| Número de colaboradores contratados | Límite del plan, se aplica al invitar | |
| ¿Hay personal que sale a otra ciudad o estado? | Caso de la Etapa 11 (comisiones), que **aún no existe** | |

**Nota sobre la geocerca:** la de la empresa demo es de 40 m con precisión máxima aceptada de 100 m. Para el piloto, medir el radio con el celular en el sitio real; en interiores el GPS pierde precisión (prueba pendiente, ver `docs/CHECKLIST_LANZAMIENTO.md` §6).

## 2. Pasos del alta (en este orden)

1. **Antes de empezar, confirmar** que están cerrados los puntos 🔒 de `docs/CHECKLIST_LANZAMIENTO.md` o que tienes aprobados por escrito los que queden abiertos. En particular: aviso de privacidad y términos definitivos, y qué pasa con `/registro` (abierto o solo NesAura).
2. **Invitación al administrador** (el registro público está cerrado, decisión del 12-dic-2026): en Supabase de `checador-prod` → Authentication → Users → **Invite user**, con el correo del administrador del cliente. El enlace funciona desde cualquier navegador y vence en 24 horas.
3. El administrador acepta la invitación, crea su contraseña y completa el onboarding: nombre de la empresa, primera sucursal y zona horaria. Queda como administrador.
4. **Sucursales**: crear cada una, con geocerca y método de registro.
5. **Horarios**: crear los de la ficha.
6. **Personal**: invitar uno por uno, asignando sucursal y horario. Si el administrador también checa, usar «Registrarme como colaborador».
7. **Supervisores**: dar rol en la ficha de la persona.
8. **Prueba con el cliente**: una entrada, un descanso y una salida desde el celular de un colaborador, dentro y fuera de la geocerca; si hay QR, abrir la pantalla QR y leerla.
9. Entregar las guías `docs/GUIA_ADMINISTRADOR.md`, `docs/GUIA_SUPERVISOR.md` y `docs/GUIA_COLABORADOR.md` (siguen como borrador: faltan capturas y validar iPhone).
10. Capacitación breve a administradores y colaboradores (Doc 06 §7).

## 3. Verificación posterior (solo lectura)

Cambia `NOMBRE_DE_LA_EMPRESA` y ejecuta cada consulta en el editor SQL de `checador-prod`. Ninguna escribe datos.

```sql
-- Sucursales con zona horaria y método efectivo (sucursal; si no tiene, empresa)
select b.name,
       coalesce(b.timezone, c.timezone_default) as zona_horaria,
       coalesce(b.registration_method, c.registration_method) as metodo
from branches b join companies c on c.id = b.company_id
where c.name = 'NOMBRE_DE_LA_EMPRESA';

-- Colaboradores activos sin horario vigente (deberían ser 0 si todos tienen horario)
select e.employee_code, e.full_name
from employees e join companies c on c.id = e.company_id
where c.name = 'NOMBRE_DE_LA_EMPRESA' and e.status = 'active'
  and not exists (
    select 1 from employee_schedules s
    where s.employee_id = e.id and s.effective_from <= current_date
      and (s.effective_to is null or s.effective_to >= current_date));

-- Invitaciones pendientes (colaborador activo que aún no tiene cuenta)
select e.employee_code, e.full_name, e.email
from employees e join companies c on c.id = e.company_id
where c.name = 'NOMBRE_DE_LA_EMPRESA' and e.status = 'active' and e.user_id is null;

-- Al menos un administrador
select count(*) as administradores
from user_roles r join companies c on c.id = r.company_id
where c.name = 'NOMBRE_DE_LA_EMPRESA' and r.role = 'admin';
```

> Los nombres de columnas son los del esquema actual (`docs/BASE_DE_DATOS.md`); si una consulta falla por una columna, revisa ese documento antes de corregirla.

## 4. Plan de soporte de las primeras 2 semanas (propuesta)

Todo lo marcado «por definir» lo decide el dueño; no se inventó ningún contacto ni horario.

| Tema | Propuesta |
|---|---|
| Canal de soporte | **soporte.nesauratech@gmail.com** (definido por el dueño el 12-dic-2026). Ya aparece en las guías; **PENDIENTE**: que aparezca también en la app |
| Horario y tiempos de respuesta | Lunes a viernes de 8:00 a 18:00, excepto días festivos (definido por el dueño el 12-dic-2026). Tiempos de respuesta: **por definir** |
| Día 1 | Acompañar el primer registro de cada colaborador; confirmar que llegaron las invitaciones |
| Días 2–5 | Revisar cada mañana el panel: rechazos, jornadas abiertas e incidencias |
| Semana 2 | Revisar rechazos frecuentes (`outside_geofence`, `gps_low_accuracy`, `qr_*`) en `attendance_attempts` y ajustar radio, precisión o vigencia del QR con el cliente |
| Correcciones | Siempre con `fn_correct_attendance` desde la app (motivo ≥ 10 caracteres, auditado). Nunca borrar datos |
| Caída del servicio | El monitor de `/api/health` avisa por correo al cambiar de estado. Revisar Vercel y Supabase |
| Cierre del piloto | Medir: % de registros exitosos al primer intento, motivos de rechazo, tiempo de registro y tickets (`docs/DESPLIEGUE.md` §6) |

### Qué NO cubre el piloto hoy
- Colaboradores en comisión o de viaje (Etapa 11, solo propuesta).
- Registro sin internet: la app muestra un error y no guarda nada en silencio (regla del proyecto).
- Respaldos automáticos: llegan con Supabase Pro. Hasta entonces `checador-prod` **no tiene respaldos**; si el piloto es con datos reales, debe estar en Pro antes.
