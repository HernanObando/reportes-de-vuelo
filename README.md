# Reportes de Vuelo

Aplicación web para una compañía aérea colombiana: registro de vuelos, control de horas y fatiga de
tripulaciones, mantenimiento de aeronaves, programación de tripulaciones y reportes mensuales para la
Aerocivil (Excel y PDF con las plantillas de la compañía).

## Estado

**Fase 2 — Reglas de negocio.** Listo hasta ahora:

- Estructura del proyecto, menú lateral y rutas (Fase 0).
- Base de datos en Supabase con roles, RLS, Storage y auditoría (Fases 1.1 y 1.2).
- Inicio de sesión y acceso por rol (Fase 1.3).
- Reglas de tiempos, horas, límites y fatiga en `src/domain` (Fase 2.1).

Las pantallas de cada módulo todavía muestran "En construcción".

## Stack

- React + TypeScript, con Vite.
- Navegación: react-router-dom. Datos del servidor: @tanstack/react-query.
- Formularios y validación: react-hook-form y zod (con @hookform/resolvers).
- Base de datos, autenticación y archivos: Supabase (PostgreSQL + Auth + Storage + RLS) con
  @supabase/supabase-js; ver [ADR-0002](docs/decisiones/ADR-0002-base-de-datos.md). La app necesita
  `.env.local` con la URL y la clave publicable (copiar `.env.example`).
- Pruebas: Vitest + Testing Library (jsdom), cobertura con @vitest/coverage-v8.
- Calidad: ESLint y Prettier.

## Empezar

Se desarrolla en Windows desde la consola de VS Code, con Node.js y npm (probado con Node.js v26.13.1).

```bash
npm install
npm run dev
```

## Comandos

| Comando                  | Uso                                               |
| ------------------------ | ------------------------------------------------- |
| `npm run dev`            | Servidor de desarrollo                            |
| `npm run build`          | Chequeo de tipos (`tsc -b`) y build de producción |
| `npm run preview`        | Sirve el build                                    |
| `npm run lint`           | ESLint, incluida la regla de capas (ver abajo)    |
| `npm run format`         | Prettier: formatea todo el proyecto               |
| `npm run format:check`   | Prettier: solo verifica el formato, sin modificar |
| `npm run test`           | Vitest (una ejecución)                            |
| `npm run test:cobertura` | Vitest con reporte de cobertura de `src/domain`   |

Antes de dar un cambio por terminado deben pasar `build`, `lint`, `test` y `format:check`.

## Estructura

Arquitectura por módulos con capas. La decisión y sus razones están en
[ADR-0001](docs/decisiones/ADR-0001-arquitectura.md).

```
src/
  app/                 router, providers, layout con menú lateral
  features/<módulo>/
    components/        vista: componentes React
    hooks/             controlador: estado, React Query, formularios
    services/          acceso a datos y casos de uso (usa src/lib)
    types.ts           tipos del módulo
    index.ts           API pública del módulo
  domain/              reglas de negocio puras, con pruebas
  lib/                 infraestructura: base de datos, Excel, PDF, fechas
  shared/              ui/, hooks/, utils/ reutilizables
```

Módulos: vuelos, horas, mantenimiento, tripulacion, programacion, aerocivil, reportes, configuracion,
direccion y sesion (inicio de sesión, estado de la sesión y pantallas de acceso).

### Reglas de capas

- `components → hooks → services → lib`. Cualquier capa puede usar `domain`.
- Las reglas de negocio viven en `src/domain`: funciones puras, sin React ni E/S, con pruebas.
- Un módulo usa a otro solo a través de su `index.ts` (`@/features/<módulo>`). Dentro del mismo módulo se
  usan rutas relativas.

`npm run lint` hace cumplir automáticamente:

- Los archivos de `components/` no importan `src/lib` ni `services/`.
- Los archivos de `hooks/` no importan `src/lib`: pasan por `services/` del módulo.
- `src/domain` no importa paquetes de React (`react*`, `@tanstack/react-*`, `react-hook-form`) ni nada de
  `src/features`, `src/lib`, `src/app` o `src/shared`.
- Ningún archivo importa el interior de otro módulo (`@/features/<módulo>/...` o rutas relativas hacia
  otro módulo).

## Convenciones

- TypeScript estricto. Alias de importación `@/` → `src/`.
- Nombres del dominio aeronáutico en español (vuelo, tripulante, aeronave, quincena, matrícula…).
- Las horas se guardan en **minutos enteros**.
- Zona horaria **America/Bogota**. Formato de hora **24 h `HH:MM`**.
- Pruebas junto al código: `archivo.test.ts(x)`.

## Documentación

- `docs/decisiones/`: decisiones de arquitectura (ADR).
- `docs/legacy/`: prototipo original (`reportes_vuelo.html`), solo como referencia funcional, e
  [inventario](docs/legacy/INVENTARIO.md) de sus pantallas, reglas y reportes.
- `docs/plantillas/`: plantillas oficiales de Excel y Word.
- `docs/referencia/`: ejemplos de documentos de vuelo.
- `CLAUDE.md`: instrucciones para Claude Code.
