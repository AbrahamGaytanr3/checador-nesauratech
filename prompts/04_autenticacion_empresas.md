# Etapa 4A — Autenticación y alta de empresa

Requisito: etapa 3 aprobada. Elimina de `demo-data.ts` lo que esta etapa reemplace.

## Objetivo
Que un dueño de PYME se registre, cree su empresa (queda como administrador) y que cualquier usuario inicie sesión, recupere su contraseña y sea dirigido a la interfaz que le corresponde según su rol.

## Tareas
1. **Registro de empresa** (`/registro`): nombre, correo, contraseña (mín. 10 caracteres), nombre de empresa, nombre de la primera sucursal, zona horaria (por defecto `America/Mexico_City`), aceptación de aviso de privacidad y términos (enlaces a páginas `/privacidad` y `/terminos` con texto provisional marcado como PENDIENTE de revisión legal). Flujo: `auth.signUp` → (si se requiere confirmación de correo, pantalla “revisa tu correo”) → al primer inicio de sesión sin empresa, pantalla `/onboarding` que llama `fn_create_company`.
2. **Inicio de sesión** (`/login`) con email/contraseña, mensajes de error genéricos (no revelar si el correo existe), estado de carga, bloqueo del botón durante el envío.
3. **Recuperación** (`/recuperar` y `/restablecer`) con `resetPasswordForEmail` y `updateUser`.
4. **Cerrar sesión** desde ambos layouts.
5. **Guardias de ruta en el servidor** (`proxy.ts` para chequeos optimistas + verificación real en layouts con `server.ts`):
   - Sin sesión → `/login`.
   - Sesión sin empresa → `/onboarding`.
   - Rol `admin`/`supervisor` → puede entrar a `(admin)`; si además es colaborador con empleado vinculado, ver selector “Ir a mi checador”.
   - Solo `collaborator` → `(colaborador)`; intentar `/panel` redirige a `/inicio`.
   - Perfil `inactive` → cerrar sesión y mostrar “Tu cuenta está desactivada”.
6. Función de servidor `getSessionContext()` que devuelva usuario, empresa, roles, alcance de sucursal y empleado vinculado (una sola consulta eficiente). Pruebas unitarias con cliente simulado **solo en la prueba**.
7. Página `/configuracion` mínima: el admin puede editar nombre de empresa, razón social, zona horaria (validada en BD).

## Seguridad
- Toda autorización se verifica en el servidor; ocultar botones no es control de acceso.
- Rate limiting básico en login/registro (p. ej. contador en memoria por IP en Route Handler, documentar que en producción se usará el de Supabase/Vercel).

## Criterios de aceptación (E2E con un proyecto Supabase de pruebas)
- Registrar empresa → crear sesión → ver panel con el nombre de la empresa.
- Un segundo registro con otra empresa no ve nada de la primera (abre `/personal` y verifica lista vacía).
- Colaborador sin rol admin no puede abrir `/panel` (redirige) ni llamar RPC administrativas (respuesta 42501).
- Recuperación de contraseña envía el correo (verifica en Inbucket si es local o en los logs de Supabase).

## Entrega
Reporte de etapa. Indica claramente cualquier paso que no pudiste probar end-to-end.
