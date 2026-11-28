[README.md](https://github.com/user-attachments/files/35538898/README.md)
# checador-nesauratech# Checador de Entrada Digital — Paquete de desarrollo

**NesAura Tech** · Plataforma SaaS de control de asistencia para PYMES · Versión del paquete 1.0 (27-nov-2026)

Este paquete prepara una carpeta de proyecto para que **Claude Code** construya el sistema por etapas, con reglas permanentes, base de datos ya probada y criterios de aceptación verificables.

## Contenido

| Archivo / carpeta | Para qué sirve |
|---|---|
| `CLAUDE.md` | Instrucciones permanentes que Claude Code lee en cada sesión (stack, reglas, seguridad, formato de reporte). |
| `prompts/` | 10 prompts progresivos. Se usan **uno por uno**, en orden. |
| `supabase/migrations/` | Esquema PostgreSQL completo: tablas, RLS multiempresa, funciones de registro GPS/QR, correcciones y auditoría. |
| `supabase/tests/` | 16 pruebas SQL (aislamiento, geocerca, QR, secuencia, duplicados, correcciones, retardo). Ya pasan. |
| `scripts/test-db.sh` | Ejecuta las pruebas de base de datos en una base desechable. |
| `.env.example` | Variables de entorno necesarias. |
| `docs/BASE_DE_DATOS.md` | Explicación del modelo y contrato de las funciones RPC. |
| `docs/DISENO_VISUAL.md` | Lineamientos visuales (basados en la referencia azul/blanco aprobada). |
| `docs/CHECKLIST_PRUEBAS.md` | Checklist de pruebas y aceptación por etapa y para el piloto. |
| `docs/DESPLIEGUE.md` | Guía de despliegue (Supabase + Vercel) y lanzamiento comercial. |
| `LICENSE` | Licencia propietaria de NesAura Tech. |
| `THIRD_PARTY_LICENSES.md` | Licencias de los componentes de código abierto que se usan. |

## Requisitos en tu computadora

1. **Node.js 20 LTS o superior** y npm.
2. **Git**.
3. **Claude Code** instalado (`npm install -g @anthropic-ai/claude-code`) y sesión iniciada.
4. Una cuenta de **Supabase** (gratuita para desarrollo). Opcional: **Docker** + **Supabase CLI** si quieres una base local.
5. Opcional para pruebas de BD sin Supabase: **PostgreSQL 15+** local y `psql`.

## Cómo empezar (paso a paso)

1. Crea una carpeta, por ejemplo `C:\Proyectos\checador-nesauratech` o `~/proyectos/checador-nesauratech`.
2. Descomprime este paquete dentro de esa carpeta (que `CLAUDE.md` quede en la raíz).
3. (Recomendado) Copia los PDF 01–06 del proyecto a `docs/fuente/`.
4. Abre una terminal en la carpeta y ejecuta `git init`.
5. Ejecuta `claude` para abrir Claude Code en esa carpeta.
6. Abre `prompts/01_preparar_entorno.md`, copia **todo** su contenido y pégalo en Claude Code.
7. Cuando Claude entregue el **Reporte de etapa**, revisa el checklist de esa etapa en `docs/CHECKLIST_PRUEBAS.md`. Solo si todo está ✅, haz commit y pasa al siguiente prompt.
8. Repite hasta el prompt 10.

> Regla de oro: **no pases a la siguiente etapa si el reporte tiene ❌ o pendientes críticos.** Pide a Claude que los corrija primero.

## Etapas y prompts

| Etapa (plan) | Prompt |
|---|---|
| 1. Preparar entorno y crear proyecto | `01_preparar_entorno.md` |
| 2. Estructura visual y navegación | `02_estructura_visual.md` |
| 3. Supabase y base de datos | `03_supabase_base_datos.md` |
| 4. Usuarios, empresas y permisos | `04_autenticacion_empresas.md`, `05_colaboradores_roles.md` |
| 5. Checador GPS y QR | `06_checador_gps.md`, `07_checador_qr.md` |
| 6. Panel administrativo y reportes | `08_panel_admin_horarios_incidencias.md`, `09_reportes_exportacion.md` |
| 7. Pruebas de seguridad y funcionamiento | incluidas en cada prompt + `09` |
| 8. Despliegue y lanzamiento | `10_despliegue_lanzamiento.md` |

## Probar la base de datos ahora mismo (opcional)

```bash
TEST_PG_URL=postgresql://postgres@localhost:5432/postgres ./scripts/test-db.sh
```

Resultado esperado: 16 líneas `OK` y `=== TODAS LAS PRUEBAS DE BASE DE DATOS PASARON ===`.

## Subir este paquete a GitHub (primera vez)

Con el repositorio **privado y vacío** ya creado en GitHub:

```bash
cd checador-nesauratech            # la carpeta donde descomprimiste el paquete
git init
git add .
git commit -m "Etapa 00: paquete de desarrollo"
git branch -M main
git remote add origin https://github.com/AbrahamGaytanr3/checador-nesauratech.git
git push -u origin main
```

Verifica en GitHub que se ven `CLAUDE.md`, `prompts/`, `supabase/` y `docs/`, y que **no** aparece ningún `.env.local`.

Si ya habías creado el repositorio con un README o una licencia, primero ejecuta `git pull origin main --allow-unrelated-histories`, resuelve los conflictos dejando los archivos de este paquete y después haz `push`.

## Licencia

Software propietario. © 2026 Abraham Moisés Gaytán Ramírez / NesAura Tech. Todos los derechos reservados. Ver `LICENSE`.
Los componentes de código abierto que se usan conservan sus propias licencias. Ver `THIRD_PARTY_LICENSES.md`.

## Decisiones tomadas en este paquete (revisables)

- Un usuario pertenece a **una sola empresa** en el MVP.
- El QR es **dinámico por sucursal** (vigencia configurable, 60 s por defecto), se muestra en una pantalla/tablet de la sucursal y se guarda solo su hash.
- Los intentos rechazados guardan **distancia y precisión, no coordenadas** (minimización de datos).
- Los registros GPS aceptados guardan coordenadas redondeadas a 6 decimales; definir política de retención antes del lanzamiento.
- Suscripción inicial `trial` con límite de 10 colaboradores; precios y planes pendientes de validar (RF-16).
- Fuera del MVP: biometría, nómina, apps nativas, garantía absoluta contra GPS falso.
