# ADR-0001: Arquitectura por módulos con capas

- **Estado:** Aceptada
- **Fecha:** 2026-11-28
- **Fase:** 0 — Fundamentos

## Contexto

El prototipo (`docs/legacy/reportes_vuelo.html`) es un único archivo con estado global, HTML generado por
concatenación y reglas de negocio mezcladas con la interfaz y el acceso a datos. Esto hace difícil probar
las reglas aeronáuticas (límites de horas, fatiga, descansos, vigencias) y cambiar la base de datos o el
formato de los reportes sin romper otras partes.

La nueva aplicación (React + TypeScript + Vite) debe ser mantenible por un equipo pequeño, con reglas
verificables por pruebas automáticas.

## Decisión

Organizar el código **por módulo de negocio** (`src/features/<módulo>`) y, dentro de cada módulo,
**por capas**:

```
src/
  app/            router, providers, layout con menú lateral
  features/<m>/
    components/   vista: componentes React, sin lógica de negocio ni acceso a datos
    hooks/        controlador: orquesta estado, React Query, formularios
    services/     acceso a datos y casos de uso del módulo (usa src/lib)
    types.ts      tipos del módulo
    index.ts      API pública del módulo
  domain/         reglas de negocio puras (sin React, sin E/S), con pruebas
  lib/            infraestructura: cliente de base de datos, Excel, PDF, fechas
  shared/         ui/, hooks/, utils/ reutilizables entre módulos
```

Equivalencia con MVC: `domain` + `services` = modelo, `hooks` = controlador, `components` = vista.

Regla de dependencias: `components → hooks → services → lib`, y cualquier capa puede usar `domain`.
`domain` no depende de nada del proyecto. Un módulo usa a otro solo a través de su `index.ts`.

Módulos: vuelos, horas, mantenimiento, tripulacion, programacion, aerocivil, reportes, configuracion,
direccion y sesion.

`sesion` se añadió en la Fase 1.3 (2026-12-03): inicio de sesión, estado de la sesión (usuario, perfil y
rol) y pantallas de acceso. Sigue las mismas capas; `src/app` lo usa solo por su `index.ts` para proteger
rutas y filtrar el menú por rol.

## Por qué no MVC clásico

- **Carpetas por tipo técnico** (`models/`, `views/`, `controllers/`) dispersan un mismo caso de uso en
  todo el árbol; agrupar por módulo mantiene junto lo que cambia junto.
- **React no tiene controladores** como objeto: el rol lo cumplen los hooks. Forzar clases controlador
  añade capas sin beneficio.
- **El "modelo" se divide en dos**: reglas puras (`domain`, fáciles de probar y estables) y acceso a datos
  (`services` + `lib`, que cambiarán al elegir base de datos). Mezclarlos repetiría el problema del prototipo.
- **El servidor de estado** (React Query) cubre caché y sincronización que en MVC clásico recaería en el modelo.

## Consecuencias

- Las reglas aeronáuticas se prueban con Vitest sin montar componentes.
- Cambiar la base de datos o la librería de Excel/PDF afecta solo `lib/` y `services/`.
- Más archivos y carpetas que un enfoque plano; se acepta por la claridad de responsabilidades.
- Hay que vigilar en revisión que los componentes no importen `lib/` ni servicios directamente.
