# Etapa 4B — Sucursales, colaboradores, roles e invitaciones

Requisito: etapa 4A aprobada.

## Objetivo
El administrador administra sucursales y colaboradores, invita cuentas personales por correo y asigna roles con alcance (RF-02 a RF-05).

## Tareas
1. **Sucursales** (`/sucursales`): listado, alta, edición (nombre, dirección, zona horaria opcional, método de registro opcional: “Usar el de la empresa / GPS / QR / GPS + QR”), activar/desactivar (sin borrar).
2. **Geocercas** dentro del detalle de sucursal: alta/edición de centro (lat/lng) y radio (10–5000 m). Botón “Usar mi ubicación actual” (con permiso del navegador). Vista de mapa **opcional**: si la agregas, usa Leaflet + OpenStreetMap y respeta su atribución; si no, muestra un enlace “Ver en mapa”. Valida con Zod los rangos antes de enviar (la BD vuelve a validar).
3. **Colaboradores** (`/personal`): tabla con búsqueda, filtro por sucursal y estado, paginación del lado del servidor. Alta/edición: código de empleado (único por empresa), nombre, correo, sucursal, rol (colaborador/supervisor/admin) y, para supervisor, alcance (toda la empresa o una sucursal). Baja lógica con confirmación (“El historial se conserva”). Reactivación.
4. **Invitación de cuenta** — Route Handler `POST /api/admin/invitations` (servidor):
   1. Verifica con el cliente de sesión que quien llama es `admin` de la empresa (consulta `app_is_admin`).
   2. Verifica el límite `subscriptions.max_employees` (colaboradores activos). Si se excede, responde 409 con mensaje claro.
   3. Con `admin.ts`: `auth.admin.inviteUserByEmail(email, { redirectTo: APP_URL + '/restablecer' })`. Si el usuario ya existe en otra empresa, responde 409 “Este correo ya pertenece a otra empresa”.
   4. Actualiza `profiles.company_id`, crea/actualiza `employees.user_id` y el rol en `user_roles` — todo con validación de que la sucursal pertenece a la empresa del admin.
   5. Si un paso falla, revierte los anteriores (o deja el estado consistente) y regístralo.
   Valida el cuerpo con Zod. Pruebas de integración de este handler (admin válido, no admin, otra empresa, límite excedido, correo existente).
5. **Reenviar invitación** y **ver estado** (invitado / activo / desactivado).
6. **Roles**: pantalla para cambiar rol/alcance. El último administrador activo no puede quitarse el rol a sí mismo (valida en servidor).

## Criterios de aceptación
- E2E: admin crea sucursal con geocerca, invita colaborador, el colaborador acepta (en local con Inbucket), inicia sesión y solo ve su propia información.
- Supervisor con alcance a sucursal A1 solo ve colaboradores de A1.
- Pruebas que demuestren que un admin de la empresa B no puede invitar ni editar personal de A (aunque envíe IDs válidos de A manualmente).
- Auditoría: altas, cambios de rol y bajas aparecen en `audit_logs` con el actor correcto.

## Entrega
Reporte de etapa.
