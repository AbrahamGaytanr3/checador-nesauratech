# Licencias de terceros

El Checador de Entrada Digital es software propietario de NesAura Tech (ver `LICENSE`), pero usa componentes de código abierto. Cada uno conserva su propia licencia. Esta tabla resume los previstos en el stack. **Al cerrar la etapa 9, Claude Code debe regenerarla con las versiones reales instaladas** (por ejemplo con `npx license-checker --production --summary`) y confirmar que no haya licencias incompatibles (GPL/AGPL) en dependencias de producción.

| Componente | Uso | Licencia |
|---|---|---|
| Next.js | Framework de la aplicación | MIT |
| React / React DOM | Interfaz | MIT |
| TypeScript | Lenguaje | Apache-2.0 |
| Tailwind CSS | Estilos | MIT |
| @supabase/supabase-js, @supabase/ssr | Cliente de datos y autenticación | MIT |
| Supabase CLI | Migraciones y desarrollo local | MIT |
| PostgreSQL | Base de datos | PostgreSQL License |
| Zod | Validación | MIT |
| lucide-react | Íconos | ISC |
| qrcode | Generación de QR | MIT |
| @zxing/browser *u* html5-qrcode | Lectura de QR | Apache-2.0 |
| exceljs | Exportación a Excel | MIT |
| Leaflet (opcional) | Mapa de geocercas | BSD-2-Clause |
| Datos de OpenStreetMap (opcional) | Mapas | ODbL 1.0: exige mostrar “© OpenStreetMap contributors” |
| Vitest | Pruebas unitarias | MIT |
| Playwright | Pruebas E2E | Apache-2.0 |
| Inter (fuente) | Tipografía | SIL Open Font License 1.1 |

## Obligaciones prácticas

- **MIT, ISC, BSD y Apache-2.0:** conservar los avisos de copyright y de licencia de cada paquete (ya vienen en `node_modules` y en los archivos que genera el build). Apache-2.0 además exige conservar cualquier archivo `NOTICE`.
- **OpenStreetMap:** si se usa el mapa, mostrar la atribución visible en el propio mapa.
- **SIL OFL:** no vender la fuente por separado. Su uso dentro de la aplicación está permitido.
- Antes de agregar cualquier dependencia nueva, revisar su licencia y anotarla aquí.
