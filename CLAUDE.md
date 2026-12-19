# Reportes de Vuelo

Aplicación web para una compañía aérea colombiana: registro de vuelos, control de horas y fatiga de
tripulaciones, mantenimiento de aeronaves, programación de tripulaciones y reportes mensuales para la
Aerocivil (Excel y PDF con las plantillas de la compañía).

- Referencia funcional (no copiar código): `docs/legacy/reportes_vuelo.html`. Contiene un bloque enorme en
  base64 (`const TPL={...}`): ignorarlo al leer. Resumen en `docs/legacy/INVENTARIO.md`.
- Plantillas oficiales: `docs/plantillas/`. Ejemplo de documentos de vuelo: `docs/referencia/`.
- Decisiones de arquitectura: `docs/decisiones/`.
- La carpeta `Reporte de Vuelos/` es el original de las plantillas: no tocar (está en `.gitignore`).

## Stack

React + TypeScript (Vite), react-router-dom, @tanstack/react-query, zod, react-hook-form.
Pruebas: Vitest + Testing Library (jsdom). Formato: Prettier. Lint: ESLint (config de Vite).

## Arquitectura (ver ADR-0001)

```
src/
  app/              router, providers, layout con menú lateral
  features/<módulo>/  components/ (vista) · hooks/ (controlador) · services/ (datos) · types.ts · index.ts
  domain/           reglas de negocio puras con pruebas
  lib/              cliente de base de datos, Excel, PDF, fechas
  shared/           ui/, hooks/, utils/
```

Módulos: vuelos, horas, mantenimiento, tripulacion, programacion, aerocivil, reportes, configuracion, direccion,
sesion (inicio de sesión, estado de la sesión y pantallas de acceso; Fase 1.3).

### Regla de capas

- Los **componentes no llaman a la base de datos** ni a `src/lib` directamente: usan hooks del módulo,
  que usan services, que usan `src/lib`.
- Las **reglas de negocio viven en `src/domain`** y son **funciones puras con pruebas** (sin React, sin E/S).
- Un módulo usa a otro solo a través de su `index.ts`.
- Alias de importación: `@/` → `src/`.

## Convenciones

- TypeScript estricto (`strict: true`); sin `any` salvo justificación.
- Nombres en **español** para el dominio aeronáutico (vuelo, tripulante, aeronave, quincena, matrícula…).
- Las **horas se guardan en minutos enteros**.
- Zona horaria **America/Bogota**.
- Formato de hora **24 h `HH:MM`**.
- Pruebas junto al código: `archivo.test.ts(x)`.

## Comandos

| Comando           | Uso                                               |
| ----------------- | ------------------------------------------------- |
| `npm run dev`     | Servidor de desarrollo                            |
| `npm run build`   | Chequeo de tipos (`tsc -b`) y build de producción |
| `npm run preview` | Sirve el build                                    |
| `npm run lint`    | ESLint                                            |
| `npm run format`  | Prettier sobre todo el proyecto                   |
| `npm run test`    | Vitest (una ejecución)                            |

## Entorno

El proyecto se trabaja en **Windows desde la consola de VS Code**.

**Regla de Darío (10-dic-2026, actualizada el 12-dic-2026):** la app que usa Darío (PC, iPhone, iPad) se
compila y se corre desde `main`, o desde una rama **solo si la migración de esa rama ya está aplicada en la
base** (`git branch --show-current` antes de `npm run build` o de `scripts/iniciar-app-red-local.bat`). Una rama
con migración sin aplicar consulta tablas que aún no existen y rompe pantallas. **Fase 9.3a
(bitácora de pilotos) cerrada y unida a `main` el 12-dic-2026** (sus migraciones, hasta
`20261212190000`, están aplicadas). **Fase 9.3b (vuelos externos) cerrada y unida a `main` el 14-dic-2026,
probada por Darío** (su migración `20261214120000` está aplicada). Hoy: `fase-9.2d-retencion` **no** puede correr (la migración de
retención, ADR-0018, no está aplicada y sigue pendiente de la prueba de Duvan).
**Fase 9.3c (firma del director, ADR-0022) unida a `main` el 19-dic-2026** (su migración `20261219120000` está
aplicada); la prueba manual de Darío (sección 22 de la guía) está pendiente.

## Datos durante el desarrollo (criterio de Darío)

- Mientras se desarrolla, la base tiene **datos de prueba**: compañía, aeronaves y tripulantes ficticios.
  En la **Fase 9** se borran y se cargan los datos reales.
- Los datos de prueba se conservan después de una prueba manual; solo se borran si Darío lo pide.
- Ejemplos: los datos de la compañía en Configuración, el aeropuerto SKAR (El Edén, Armenia) y las
  aeronaves de prueba como HK900 y HK901. Los aeropuertos que cargan las migraciones vienen del prototipo.

## REGLAS OBLIGATORIAS (no negociables)

1. No improvises. Si un comando falla, una dependencia no instala, un test no pasa o algo es ambiguo: DETENTE, muestra el error exacto y propone opciones. No apliques soluciones alternativas, atajos ni "workarounds" sin aprobación.
2. No inventes nada: ni APIs, ni versiones, ni paquetes, ni flags, ni nombres de campos. Si no lo puedes verificar (documentación oficial, npm view, el código del repo), dilo.
3. No marques nada como terminado sin verificarlo ejecutando build, lint y tests; reporta el comando y su resultado real.
4. No salgas del alcance de esta fase. No toques archivos ni módulos que no se indican.
5. No borres ni sobrescribas archivos existentes, ni hagas push, sin preguntar.
6. Si el código legado (docs/legacy) contradice este prompt, pregunta cuál manda.
7. Al terminar entrega un REPORTE con: Hecho · Verificado (comandos y salida) · Pendiente · Problemas encontrados · Decisiones que necesitan a Darío o a Duvan.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:

- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `/graphify ./src --update` to keep the graph current (the skill's incremental update; code-only changes need no API cost). It updates graphify-out/ at the repo root. Do not use the CLI `graphify update <path>`: it writes a separate graph to `<path>/graphify-out`.
- **Regla de Darío:** actualiza el grafo con `/graphify ./src --update` solo cuando cambie código (`.ts`/`.tsx`). Si el commit solo toca documentación (README, ADR, `.md`), no actualices el grafo.
- **Regla de Darío:** si la actualización parcial pierde relaciones (por ejemplo, nodos sueltos `shared_ui_index_*` o relaciones con otros archivos que desaparecen), re-analiza todo `src` (solo AST, sin costo de tokens) sin preguntar, conservando los nodos de los documentos, e indícalo en el reporte.
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
