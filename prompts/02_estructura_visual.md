# Etapa 2 — Estructura visual y navegación

Lee `docs/DISENO_VISUAL.md`. Esta etapa construye el **esqueleto visual** y la PWA. No conecta datos reales todavía; todo dato mostrado debe marcarse en el reporte como **PENDIENTE (datos de ejemplo)** y vivir en un único archivo `src/lib/demo-data.ts` que se eliminará en etapas posteriores.

## Tareas
1. **Tokens de diseño** con `@theme` en `src/app/globals.css` (Tailwind 4) según la paleta de `DISENO_VISUAL.md`. Fuente Inter con `next/font`.
2. **Componentes base** en `src/components/ui/`: `Button` (variantes primary, outline, ghost, danger; estado loading), `Card`, `Badge` (con ícono + texto), `Input`, `Select`, `Label`, `Table` responsiva, `Modal`/`Dialog` accesible, `Toast`/alerta con `aria-live`, `EmptyState`, `Spinner`. Cada uno con prueba unitaria de render y accesibilidad básica.
3. **Layouts**:
   - `(auth)`: tarjeta centrada con logo de texto “NesAura Tech”.
   - `(colaborador)`: encabezado azul, contenido, navegación inferior (Inicio, Historial, Perfil), optimizado para 360–430 px.
   - `(admin)`: sidebar azul oscuro colapsable (menú hamburguesa en móvil), barra superior con selector de sucursal y menú de usuario.
4. **Pantallas esqueleto** (Doc 04) con estructura y textos definitivos, sin lógica: login, registro de empresa, recuperar contraseña, inicio del colaborador (reloj en vivo con hora del dispositivo marcada como “referencial”, estado, botón circular grande), historial, perfil, panel admin, personal, sucursales, horarios, configuración, incidencias, reportes, pantalla QR.
5. **PWA**: `app/manifest.ts` (nombre, `short_name` “Checador”, `display: standalone`, `theme_color #1565C0`, íconos 192/512 y maskable generados como PNG simples con las iniciales “NA”), service worker que cachee solo el *app shell* y archivos estáticos. **Nunca** cachear `/api/*` ni llamadas a Supabase. Página `/offline` con el mensaje de Doc 04.
6. Metadatos en español (`lang="es-MX"`), `viewport` adecuado, títulos por página.

## Restricciones
- Sin dependencias de UI pesadas además de las de `CLAUDE.md`. Íconos: `lucide-react` está permitido.
- El botón de registro no hace nada todavía; debe mostrar `disabled` con texto “Disponible en la etapa 6”.

## Criterios de aceptación
- Lint, typecheck, test y build sin errores.
- E2E: navegar a cada ruta del mapa de pantallas devuelve 200 y muestra su título; en viewport móvil la navegación inferior es visible y en escritorio el sidebar.
- Lighthouse (Chrome DevTools o `npx lighthouse`) en `/inicio` móvil: PWA instalable y Accesibilidad ≥ 90. Reporta los puntajes reales.

## Entrega
Reporte de etapa + capturas de pantalla (Playwright `screenshot`) de inicio del colaborador (móvil) y panel admin (escritorio) guardadas en `docs/capturas/etapa-02/`.
