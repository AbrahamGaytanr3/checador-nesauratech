## Reporte etapa 01 — Preparar el entorno y crear el proyecto

Fecha: 27-nov-2026

### Hecho y verificado
- App Next.js **16.4.6** + React 19.3 + TypeScript + Tailwind CSS 4 + ESLint 9, App Router, carpeta `src/`, alias `@/*`. Creada en carpeta temporal y fusionada **sin sobrescribir** los archivos del paquete (`git diff` sobre `supabase/`, `scripts/`, `LICENSE` = sin cambios).
- `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `target ES2022`; se excluye `supabase/`.
- Dependencias: `@supabase/supabase-js`, `@supabase/ssr` 0.12, `zod` 4, `server-only`. Dev: Vitest 5, Testing Library, jsdom, Playwright, Prettier + plugin de Tailwind, `@types/node` 22.
- Scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:watch`, `test:e2e`, `test:db`, `format`, `format:check`. `engines.node >= 22.12` y `.nvmrc` = 22.
- `src/lib/env.ts` (variables públicas, validación diferida con Zod y mensajes en español) y `src/lib/env.server.ts` (service role, con `import "server-only"`).
- `.gitignore` fusionado: ignora `.env*` **excepto** `.env.example` (el generador de Next ignoraba también `.env.example`; se corrigió).
- Estructura de carpetas de `CLAUDE.md` §6 creada (las carpetas de rutas `(auth)`, `(colaborador)`, `(admin)` se llenan en la etapa 2).
- Página inicial provisional en español, `lang="es-MX"`, `themeColor #1565C0`.

### Resultado de comandos
lint: ✅  typecheck: ✅  test: 7/7  build: ✅  e2e: 3/3 (escritorio, Pixel 7, iPhone 14)  test:db: 16/16  npm audit (producción): 0 vulnerabilidades

### PENDIENTE / simulado
- Nada simulado. La página inicial es provisional por diseño (la reemplaza la etapa 2).
- El perfil “iPhone 14” de Playwright usa Chromium con el tamaño y agente de iPhone; Safari real se prueba en dispositivo (checklist etapa 5).

### Riesgos o decisiones que requieren aprobación
- **Node.js 22 LTS obligatorio** (antes el README decía 20): Vitest 5 exige Node ≥ 22.12.
- **Next.js 16** trae cambios: `middleware.ts` ahora se llama **`proxy.ts`**, y genera un `AGENTS.md` que pide leer la documentación incluida en `node_modules/next/dist/docs/`. Se actualizaron `CLAUDE.md` y los prompts 02, 03 y 04.
- **Tailwind 4** no usa `tailwind.config`; los tokens van con `@theme` en `globals.css`. Se actualizaron `CLAUDE.md`, el prompt 02 y `docs/DISENO_VISUAL.md`.
- Nueva variable opcional `E2E_CHROME_PATH` para correr Playwright con un Chrome ya instalado.

### Cómo probarlo manualmente
1. `nvm use` (o instala Node 22) → `npm install`
2. `npx playwright install chromium`
3. `npm run lint && npm run typecheck && npm test && npm run build`
4. `npm run test:e2e`
5. `npm run dev` y abre http://localhost:3000: debe verse “Checador Digital — NesAura Tech”.
