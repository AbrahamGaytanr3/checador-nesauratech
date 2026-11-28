## Reporte etapa 02 — Estructura visual y navegación

Fecha: 27-nov-2026

### Hecho y verificado
- **Tokens de diseño** con `@theme` (Tailwind 4) en `src/app/globals.css`: `primary`, `primary-dark`, `primary-light`, `canvas`, `surface`, `line`, `ink`, `ink-muted`, `success`, `warning`, `danger` (+ variantes claras). Fuente **Inter** incluida en el proyecto (`@fontsource-variable/inter`), sin depender de Google Fonts, así funciona también sin conexión.
- **11 componentes base** en `src/components/ui/`: `Button` (primary, outline, ghost, danger y estado de carga), `ButtonLink`, `Card`, `Badge` (siempre con ícono y texto), `Field`, `Input`, `Select`, `Label`, `Table` responsiva con título accesible, `Dialog` (basado en `<dialog>` nativo), `Alert` (con `role="alert"` o `role="status"` según el caso), `EmptyState` y `Spinner`. → `tests/unit/ui.test.tsx`.
- **3 layouts**: acceso (tarjeta centrada); colaborador (encabezado azul y navegación inferior con `aria-current`); administrador (sidebar azul oscuro en escritorio, menú hamburguesa en móvil que se cierra con Escape, selector de sucursal y menú de usuario).
- **15 pantallas** del mapa del Doc 04 + portada: `/`, `/login`, `/registro`, `/recuperar`, `/inicio` (reloj en vivo y botón circular), `/historial`, `/perfil`, `/panel` (indicadores, tabla del día y gráfica semanal en SVG accesible), `/personal`, `/sucursales`, `/horarios` (marca “Cruza medianoche”), `/configuracion`, `/incidencias`, `/reportes`, `/qr` y `/offline`.
- **PWA**:
  - `app/manifest.ts` (standalone, `start_url` = `/inicio`, `theme_color` = `#1565C0`, íconos 192/512 y maskable).
  - Íconos provisionales “NA”, que se regeneran con `scripts/generate-icons.py`.
  - `favicon` y `apple-icon` propios.
  - `public/sw.js`: guarda en caché solo `/_next/static`, los íconos y `/offline`. **Nunca** guarda páginas con datos, `/api/*` ni Supabase. Las navegaciones van siempre a la red y, sin conexión, muestran `/offline`.
  - El service worker se registra solo en producción y se sirve con `Cache-Control: no-store`.
- Accesibilidad: enlace “Saltar al contenido”, `lang="es-MX"`, foco visible, botones táctiles de al menos 44 px, contraste AA y estados que no dependen solo del color.

### Resultado de comandos
lint: ✅  typecheck: ✅  test: 18/18  build: ✅  e2e: 78/78 (26 pruebas × 3 perfiles)  test:db: 16/16  npm audit: 0 vulnerabilidades

**E2E cubre:**
- Las 15 rutas responden 200 y muestran su título.
- Navegación inferior en móvil y sidebar en escritorio.
- Menú hamburguesa en móvil.
- Botón de registro deshabilitado con su explicación.
- Que los estilos de Tailwind realmente se apliquen.
- Manifiesto e íconos válidos.
- Que Chrome considere la app **instalable** (`Page.getInstallabilityErrors` sin errores de la app).
- Página `/offline` cuando no hay red.
- Que el service worker **no** guarde `/api`, `/panel` ni `/inicio`.

**Lighthouse 12 (móvil):**

| Pantalla | Accesibilidad | Buenas prácticas | Rendimiento |
|---|---|---|---|
| /inicio | 100 | 100 | 98 |
| /historial | 100 | 100 | 99 |
| /perfil | 100 | 100 | 99 |
| /login | 100 | 100 | 100 |
| /registro | 100 | 100 | 98 |
| /panel | 100 | 100 | 98 |
| /personal | 100 | 100 | 100 |
| /configuracion | 100 | 100 | 96 |

Lighthouse 12 ya no tiene categoría PWA. La instalabilidad se verifica con la prueba E2E indicada arriba.

### PENDIENTE / simulado
- **Datos de ejemplo**: 13 archivos importan `src/lib/demo-data.ts`. Cada pantalla lo muestra con el aviso “Datos de ejemplo…”. Se reemplazan en las etapas 4 a 6 y el archivo debe eliminarse al cerrar la etapa 6.
- **Formularios y botones sin acción**: están **deshabilitados** y, cuando aplica, muestran un aviso visible “Pendiente: … Se activa en la etapa N”. No hay botones activos que no hagan nada.
- **Reloj**: usa la hora del dispositivo, rotulada como “Hora referencial”. Se sincroniza con el servidor en la etapa 5A.
- **Íconos y marca**: provisionales (“NA”) hasta tener el logotipo definitivo.
- **Textos legales**: el aviso de privacidad y los términos están pendientes de revisión legal.
- **Dispositivos**: la prueba de instalación en Android y iPhone reales queda para el checklist de la etapa 5.

### Riesgos o decisiones que requieren aprobación
- **Corrección propia**: al agregar los encabezados del service worker sobrescribí `next.config.ts` y se perdió el cargador de Tailwind (`@tailwindcss/turbopack`), además de `cacheComponents` y `partialPrefetching`. Se restauró, y ahora una prueba E2E verifica que los estilos se apliquen para que no vuelva a pasar sin detectarse.
- Con `cacheComponents: true` (valor por defecto de Next 16) no se puede usar `export const dynamic`. Las etapas siguientes deben leer la documentación de *Cache Components* antes de manejar datos dinámicos.
- Paleta y tipografía según `docs/DISENO_VISUAL.md`. Se ajustó un texto que no cumplía el contraste AA sobre azul.

### Cómo probarlo manualmente
1. `npm install && npm run build && npm run start`
2. En el celular (misma red) o con las herramientas de desarrollo de Chrome en modo móvil, abre `/inicio`: reloj, botón circular y navegación inferior.
3. Abre `/panel` en escritorio: sidebar e indicadores. Reduce la ventana y usa el menú ☰.
4. Chrome → menú ⋮ → “Instalar Checador…”: la app se abre en su propia ventana.
5. Herramientas de desarrollo → Network → Offline, y navega: aparece “Sin conexión”.
6. Capturas de referencia: `docs/capturas/etapa-02/`.
