## Reporte etapa 05 (4B) — Sucursales, colaboradores, invitaciones y roles

### Hecho y verificado
- **Base de datos** (migración `20261128000003_team_management.sql`, aplicada en `checador-dev` con aprobación): `fn_link_invited_user`, `fn_set_member_role`, `fn_team_account_status`, triggers de "último administrador". Pruebas SQL 19–24 → `test:db` 24/24.
- **`POST /api/admin/invitations`** (`src/app/api/admin/invitations/route.ts` + `src/lib/team/invitations.ts`): verifica Origin, Zod, sesión, admin (`app_is_admin`), colaborador activo con correo, límite del plan (409), `inviteUserByEmail` (cuenta existente → 409), vinculación vía `fn_link_invited_user` y **rollback** (borra la cuenta recién creada) si falla. Reenvío de invitación. 11 pruebas de integración del handler con clientes falsos (`tests/unit/invitations.test.ts`).
- **Aceptar invitación** `/bienvenida`: lee el token del fragmento, crea la sesión y manda a "Crea tu contraseña". E2E: sin token muestra el error.
- **Sucursales** `/sucursales`, `/sucursales/nueva`, `/sucursales/[id]`: lista real, alta/edición (nombre, dirección, zona y método opcionales = heredan de la empresa), geocerca (centro + radio 10–5000 m, Zod, botón "Usar mi ubicación actual", enlace "Ver en mapa" a OpenStreetMap), activar/desactivar con confirmación. Supervisores: solo lectura y solo sus sucursales.
- **Personal** `/personal`, `/personal/nuevo`, `/personal/[id]`: búsqueda, filtros de sucursal y estado y paginación del lado del servidor (20 por página); estado de cuenta (Sin invitar / Invitado / Activo / Desactivado) y rol; alta con invitación opcional; edición (número único por empresa → error en el campo; el correo no cambia si ya tiene cuenta); invitar/reenviar; cambio de rol y alcance; baja lógica con confirmación ("El historial se conserva") y reactivación.
- **Criterios de aceptación verificados en la nube** (bloque SQL con `request.jwt.claims` y rollback total):
  - Supervisor con alcance A1: ve 2 colaboradores (solo A1), 0 de A2, no puede editar.
  - Admin B con IDs válidos de A: `update` afecta 0 filas; `insert` de colaborador y geocerca → 42501; `fn_set_member_role` y `fn_link_invited_user` → `employee_not_found`.
  - El último admin no puede quitarse el rol (`last_admin`).
  - Baja lógica conserva el registro; `audit_logs` con actor = admin A (11 filas), 0 filas con actor B en la empresa A.
  - Número de empleado duplicado → 23505.
- Revisión visual en celular (Pixel 7) de los formularios: sin desbordamiento horizontal (scrollWidth 412 = viewport 412).

### Resultado de comandos
lint: ✅  typecheck: ✅  build: ✅  test: 132/132  test:db: 24/24  e2e: 107 pasaron, 13 omitidas (requieren usuarios de prueba)

### PENDIENTE / simulado
- **E2E invitar → aceptar → iniciar sesión con Inbucket**: no se puede ejecutar aquí (no hay Supabase local con Inbucket y el entorno no alcanza supabase.co). El flujo está cubierto por las pruebas del handler y la verificación SQL, pero **no se probó de punta a punta con un correo real**.
- **Correo**: el SMTP predeterminado de Supabase solo entrega a miembros del equipo del proyecto. Para invitar a colaboradores reales falta configurar SMTP propio.
- **`SUPABASE_SERVICE_ROLE_KEY`** (clave secreta `sb_secret_…`) debe agregarse en Vercel como variable de servidor. Sin ella, invitar responde 503 con mensaje claro. No la pegues en el chat.
- En Supabase → Authentication → URL Configuration, agregar `https://<tu-dominio>/bienvenida` a las Redirect URLs.
- El mapa embebido es opcional según el prompt; se dejó el enlace "Ver en mapa".
- `/reportes` y `/qr` aún usan sucursales de ejemplo (etapas 6–7).

### Riesgos o decisiones que requieren aprobación
- Los **nombres** de todas las sucursales son visibles por RLS para cualquier miembro de la empresa (diseño de la migración base). El panel muestra al supervisor solo las de su alcance; los datos del personal sí los limita RLS.
- Si una invitación se acepta pero el colaborador se da de baja antes, la cuenta queda sin acceso (estado "Desactivado").

### Cómo probarlo manualmente
1. Entra como admin → Sucursales → "Nueva sucursal" → guarda → en el detalle pulsa "Usar mi ubicación actual" → "Guardar geocerca".
2. Personal → "Agregar colaborador" con tu propio correo (debe ser miembro del equipo de Supabase mientras no haya SMTP) y "Enviar invitación".
3. Abre el correo, pulsa el enlace → crea tu contraseña → entras al checador.
4. Como admin, en la ficha cambia el rol a Supervisor de una sucursal; entra con esa cuenta y comprueba que solo ves esa sucursal.
5. "Dar de baja" → confirma → el colaborador aparece en el filtro "Dados de baja" y puede reactivarse.
