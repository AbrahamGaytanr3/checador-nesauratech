# Etapa 1 — Preparar el entorno y crear el proyecto

Lee `CLAUDE.md`, `README.md` y `docs/BASE_DE_DATOS.md` antes de empezar. Esta etapa **no** incluye pantallas ni lógica de negocio.

## Objetivo
Crear la base técnica del proyecto Next.js + TypeScript + Tailwind con calidad, pruebas y estructura listas, **sin borrar** los archivos del paquete (`CLAUDE.md`, `prompts/`, `supabase/`, `docs/`, `scripts/`, `.env.example`, `.gitignore`).

## Tareas
1. Verifica versiones de Node (≥ 22.12), npm y git. Si algo falta, detente y dime cómo instalarlo.
2. Crea la app Next.js (última versión estable, App Router, TypeScript, Tailwind, ESLint, carpeta `src/`, alias `@/*`) **en la carpeta actual**. Si el generador no permite carpeta con archivos, créala en una carpeta temporal y mueve los archivos sin sobrescribir los del paquete. Fusiona `.gitignore` en lugar de reemplazarlo.
3. Activa `strict: true` y `noUncheckedIndexedAccess: true` en `tsconfig.json`.
4. Instala: `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `server-only`. Dev: `vitest`, `@vitejs/plugin-react`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `@playwright/test`, `prettier`, `prettier-plugin-tailwindcss`.
5. Scripts en `package.json`: `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (vitest run), `test:watch`, `test:e2e` (playwright), `test:db` (`bash scripts/test-db.sh`), `format`.
6. Crea la estructura de carpetas de `CLAUDE.md` §6 con archivos `index` mínimos solo donde sean necesarios (no crees pantallas todavía).
7. Crea `src/lib/env.ts` que valide con Zod las variables públicas y, en un archivo separado `src/lib/env.server.ts` con `import 'server-only'`, la `SUPABASE_SERVICE_ROLE_KEY`. Falla con mensaje claro en español si faltan.
8. Configura Vitest (entorno jsdom) y Playwright (Chromium + perfil móvil Pixel 7 e iPhone 14). Escribe **una** prueba unitaria real de `env.ts` y **una** prueba E2E que abra `/` y verifique que responde 200.
9. Reemplaza la página inicial por una página simple “Checador Digital — NesAura Tech” (sin diseño final).
10. Primer commit: `Etapa 01: proyecto base`.

## Criterios de aceptación
- `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` terminan sin errores.
- `npm run test:e2e` pasa (instala navegadores de Playwright si hace falta).
- Los archivos del paquete siguen intactos (`git diff --stat` sobre ellos = sin cambios).
- No hay claves reales en el repositorio.

## Entrega
Reporte de etapa (formato `CLAUDE.md` §8) con la salida real de los comandos y el árbol de carpetas (`src/` a dos niveles).
