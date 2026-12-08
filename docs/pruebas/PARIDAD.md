# Paridad con el prototipo

Revisión de la Fase 9.2 (8 de diciembre de 2026): cada función de [INVENTARIO.md](../legacy/INVENTARIO.md) frente a
la app actual. En la Fase 9.2 no se implementó nada; las funciones aprobadas se hicieron en la Fase 9.2b
([ADR-0017](../decisiones/ADR-0017-paridad-fase-9-2b.md)). Lo que dice **FALTA** sigue pendiente.

Estados: **igual** · **mejorada** · **cambiada** (por decisión, con su ADR) · **descartada** (con la razón) ·
**FALTA** (no está en la app y no encontré una decisión que lo descarte).

## Decisiones de Darío (8 de diciembre de 2026)

- **F2 (eliminar varios vuelos a la vez): descartada.** Borrar uno por uno es más seguro y trazable.
- **F4 (reporte por rango de fechas): descartada por ahora.** Se reporta por mes calendario; se podrá agregar
  más adelante.
- **F1, F3, F5, F6 y F7: aprobadas** (Fase 9.2b). F3 se hace en Excel, no en CSV.
- **F8 (restaurar un respaldo): pendiente de Duvan.**

## Lo que FALTA

| N.º | Función del prototipo                           | Qué hay hoy en su lugar                                                                                                   |
| --- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| F8  | Restaurar un respaldo (`restaurar`, `restArch`) | No implementado: pendiente de Duvan ([ADR-0013](../decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md)) |

## Pantallas

| Función del prototipo                        | Dónde está en la app                         | Estado y respaldo                                                                                                  |
| -------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Menú lateral                                 | Menú según el rol                            | cambiada ([ADR-0002](../decisiones/ADR-0002-base-de-datos.md): roles piloto, director y admin)                     |
| Fecha y relojes Colombia / UTC (`tick`)      | Encabezado                                   | mejorada ([ADR-0015](../decisiones/ADR-0015-mejoras-1.md))                                                         |
| Indicadores del mes (`kpis`)                 | `/direccion` (arriba del tablero)            | cambiada: solo en Dirección ([ADR-0017](../decisiones/ADR-0017-paridad-fase-9-2b.md), F1)                          |
| Registrar vuelo, con todos sus campos        | `/vuelo`                                     | mejorada ([ADR-0006](../decisiones/ADR-0006-registro-de-vuelo.md): avisos antes de guardar)                        |
| Al guardar, ir al Historial                  | `/vuelo` queda limpio y confirma             | cambiada ([ADR-0006](../decisiones/ADR-0006-registro-de-vuelo.md), decisión 7)                                     |
| Medidores día, quincena, mes, trimestre, año | `/horas`                                     | mejorada ([ADR-0007](../decisiones/ADR-0007-panel-y-control-de-horas.md))                                          |
| Historial anual por mes o trimestre móvil    | `/horas`                                     | cambiada ([ADR-0007](../decisiones/ADR-0007-panel-y-control-de-horas.md): dos columnas, sin alternar)              |
| Banner de alertas de horas                   | `/direccion` y `/direccion/horas`            | igual ([ADR-0017](../decisiones/ADR-0017-paridad-fase-9-2b.md), F6)                                                |
| Tiempo por aeronave y piloto × aeronave      | `/horas` y `/direccion/horas`                | mejorada: con periodo elegible ([ADR-0017](../decisiones/ADR-0017-paridad-fase-9-2b.md), F7)                       |
| Tarjeta por aeronave con barra               | `/mantenimiento` (tabla con estado en texto) | cambiada ([ADR-0005](../decisiones/ADR-0005-patron-pantallas.md), [ADR-0015](../decisiones/ADR-0015-mejoras-1.md)) |
| Registrar servicio e historial de servicios  | `/mantenimiento/:aeronaveId`                 | mejorada ([ADR-0008](../decisiones/ADR-0008-servicios-y-combustible.md): editar y eliminar)                        |
| Historial de vuelos                          | `/historial` y `/mis-vuelos`                 | mejorada (filtros, totales y detalle)                                                                              |
| Selección múltiple y eliminar                | `/historial/:id` (uno a uno)                 | descartada: borrar uno por uno es más seguro y trazable (F2)                                                       |
| Exportar CSV                                 | `/historial` → Exportar a Excel              | cambiada: Excel con los filtros ([ADR-0017](../decisiones/ADR-0017-paridad-fase-9-2b.md), F3)                      |
| Dirección protegida con código de 4 dígitos  | Inicio de sesión y rol                       | cambiada ([ADR-0002](../decisiones/ADR-0002-base-de-datos.md), decisión 6)                                         |
| Configuración: alta y baja de aeronaves      | `/mantenimiento` (admin)                     | cambiada ([ADR-0005](../decisiones/ADR-0005-patron-pantallas.md), Fase 3.2)                                        |

## Dirección de operaciones

| Función del prototipo                               | Dónde está en la app                          | Estado y respaldo                                                                                                                       |
| --------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Tablero: tripulantes, certificados, alertas, filtro | `/direccion` y `/direccion/tripulantes/:id`   | mejorada ([ADR-0005](../decisiones/ADR-0005-patron-pantallas.md))                                                                       |
| Programación: programada, cumplida y automática     | `/direccion/programacion`, `/mi-programacion` | mejorada ([ADR-0009](../decisiones/ADR-0009-programacion-de-tripulaciones.md))                                                          |
| Modificar datos de vuelo                            | `/historial/:id/editar`                       | mejorada ([ADR-0006](../decisiones/ADR-0006-registro-de-vuelo.md))                                                                      |
| Documentos                                          | `/direccion/documentos`                       | mejorada: con filtros, solo lectura ([ADR-0017](../decisiones/ADR-0017-paridad-fase-9-2b.md), F5)                                       |
| Control de horas                                    | `/direccion/horas`                            | mejorada ([ADR-0007](../decisiones/ADR-0007-panel-y-control-de-horas.md))                                                               |
| Reporte por rango de fechas y CSV                   | —                                             | descartada por ahora: se reporta por mes calendario (F4)                                                                                |
| Certificaciones de horas                            | `/direccion/certificaciones`, `/mis-datos`    | mejorada ([ADR-0012](../decisiones/ADR-0012-festivos-cartas-y-archivo.md): solo PDF)                                                    |
| Aeronaves: editar y renombrar matrícula             | `/mantenimiento`                              | mejorada (los vuelos apuntan a la aeronave, no a la matrícula)                                                                          |
| Combustible tanqueado del mes                       | `/direccion/combustible`                      | igual ([ADR-0008](../decisiones/ADR-0008-servicios-y-combustible.md))                                                                   |
| Respaldos: crear y descargar                        | `/direccion/respaldos`                        | mejorada ([ADR-0013](../decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md))                                          |
| Respaldos: restaurar                                | —                                             | **FALTA** (F8)                                                                                                                          |
| Aerocivil: importar Excel                           | `/direccion/aerocivil/importar`               | mejorada ([ADR-0014](../decisiones/ADR-0014-importacion-de-excel.md))                                                                   |
| Aerocivil: ver y descargar la «base de datos»       | `/direccion/aerocivil/bases-de-datos`         | cambiada ([ADR-0013](../decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md): seis tablas)                             |
| Aerocivil: reportes mensuales                       | `/direccion/aerocivil/reportes`               | mejorada ([ADR-0010](../decisiones/ADR-0010-reportes-aerocivil-excel.md), [ADR-0011](../decisiones/ADR-0011-reportes-aerocivil-pdf.md)) |
| Aerocivil: estadísticas y carta                     | `…/estadisticas` y `…/reportes`               | mejorada ([ADR-0013](../decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md))                                          |
| Datos de la compañía                                | `/configuracion` (admin)                      | igual ([ADR-0005](../decisiones/ADR-0005-patron-pantallas.md))                                                                          |
| Cambiar el código de acceso                         | —                                             | descartada: ya no hay código; la gestión de usuarios está pospuesta ([ADR-0016](../decisiones/ADR-0016-gestion-de-usuarios.md))         |
| Funciones no enlazadas desde la interfaz            | —                                             | descartada: [ADR-0002](../decisiones/ADR-0002-base-de-datos.md), P3                                                                     |

## Reglas de negocio

| Regla del prototipo (sección del inventario)        | Dónde está                             | Estado y respaldo                                                                                       |
| --------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 2.1 Tiempos y validaciones                          | `domain/tiempos.ts`                    | mejorada ([ADR-0003](../decisiones/ADR-0003-reglas-horas.md))                                           |
| 2.1 Horas de aeronave en decimales                  | Minutos enteros                        | cambiada ([ADR-0002](../decisiones/ADR-0002-base-de-datos.md), decisión 4)                              |
| 2.2 Límites por tripulante                          | `domain/limites.ts`, `domain/horas.ts` | igual en límites; base fija en tiempo total ([ADR-0003](../decisiones/ADR-0003-reglas-horas.md))        |
| 2.2 y 2.3 Umbrales de alerta y fatiga               | `domain/limites.ts`                    | cambiada: un solo criterio ([ADR-0003](../decisiones/ADR-0003-reglas-horas.md))                         |
| 2.4 Descanso mensual                                | `domain/programacion.ts`               | cambiada: Mejoras 2 ([ADR-0004](../decisiones/ADR-0004-reglas-operativas.md))                           |
| 2.4 Consecutivos, estados, propuesta y cumplida     | `domain/programacion.ts`               | igual (VUELO/ESCUELA = VUELO, [ADR-0004](../decisiones/ADR-0004-reglas-operativas.md))                  |
| 2.4 VACACIONES «VC» en pantalla y «VA» en plantilla | Igual en la app                        | igual                                                                                                   |
| 2.5 Combustible                                     | `domain/combustible.ts`                | igual ([ADR-0004](../decisiones/ADR-0004-reglas-operativas.md))                                         |
| 2.6 Mantenimiento                                   | `domain/mantenimiento.ts`              | igual; la base sigue al último servicio ([ADR-0008](../decisiones/ADR-0008-servicios-y-combustible.md)) |
| 2.7 Vigencias y alertas                             | `domain/vencimientos.ts`               | cambiada: una alerta por certificado vigente ([ADR-0004](../decisiones/ADR-0004-reglas-operativas.md))  |
| 2.8 Tipos de vuelo y deducción al importar          | Registro de vuelo e importación        | igual ([ADR-0014](../decisiones/ADR-0014-importacion-de-excel.md)); «Otro» exige texto                  |
| 2.9 PIN con bloqueo por intentos; todos admin       | Supabase Auth, roles y RLS             | cambiada ([ADR-0002](../decisiones/ADR-0002-base-de-datos.md))                                          |

## Datos y reportes

| Elemento del prototipo                             | Dónde está                           | Estado y respaldo                                                                              |
| -------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Colecciones en el navegador o `claude.use("db")`   | Tablas de Supabase                   | cambiada ([ADR-0002](../decisiones/ADR-0002-base-de-datos.md))                                 |
| Colección `users` (obsoleta)                       | —                                    | descartada: ya la convertía a `crew` el propio prototipo                                       |
| Control de vuelos (PDF)                            | Aerocivil → Reportes (Excel y PDF)   | mejorada ([ADR-0010](../decisiones/ADR-0010-reportes-aerocivil-excel.md))                      |
| Horas diarias, quincenales y mensuales (PDF)       | Aerocivil → Reportes (Excel y PDF)   | mejorada (hojas extra con más de 5 pilotos)                                                    |
| Programación cumplida (PDF y Excel)                | Aerocivil → Reportes                 | igual; además, la programada en Excel                                                          |
| Certificación de horas (PDF o HTML)                | Certificaciones                      | cambiada: solo PDF ([ADR-0012](../decisiones/ADR-0012-festivos-cartas-y-archivo.md))           |
| Carta de estadística mensual                       | Aerocivil → Reportes                 | igual ([ADR-0012](../decisiones/ADR-0012-festivos-cartas-y-archivo.md))                        |
| Reporte de operaciones por rango (HTML)            | —                                    | descartada por ahora: se reporta por mes calendario (F4)                                       |
| Historial de vuelos (CSV)                          | Historial → Exportar a Excel         | cambiada: Excel ([ADR-0017](../decisiones/ADR-0017-paridad-fase-9-2b.md), F3)                  |
| Libro «base de datos» (XLSX)                       | Bases de datos → Exportar a Excel    | cambiada ([ADR-0013](../decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md)) |
| Respaldo (JSON)                                    | Respaldos                            | mejorada ([ADR-0013](../decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md)) |
| Importar Excel (control, horas, programación)      | Aerocivil → Importar Excel           | cambiada: no crea aeronaves ([ADR-0014](../decisiones/ADR-0014-importacion-de-excel.md))       |
| Datos fijos en el código (empresa, revisión, OACI) | Configuración y tabla de aeropuertos | mejorada: editables                                                                            |
| Librerías por CDN                                  | Dependencias de npm                  | cambiada ([ADR-0014](../decisiones/ADR-0014-importacion-de-excel.md): sin SheetJS)             |
