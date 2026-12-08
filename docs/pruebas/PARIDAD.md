# Paridad con el prototipo

Revisión de la Fase 9.2 (8 de diciembre de 2026): cada función de [INVENTARIO.md](../legacy/INVENTARIO.md) frente a
la app actual. No se implementó nada: lo que dice **FALTA** espera decisión.

Estados: **igual** · **mejorada** · **cambiada** (por decisión, con su ADR) · **descartada** (con la razón) ·
**FALTA** (no está en la app y no encontré una decisión que lo descarte).

## Lo que FALTA (necesita decisión de Darío)

| N.º | Función del prototipo                                                    | Qué hay hoy en su lugar                                                                                                   |
| --- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| F1  | Fila de indicadores del mes en todas las pantallas (`kpis`)              | Los vuelos y horas del mes se ven en Estadísticas; las alertas de mantenimiento, en Mantenimiento                         |
| F2  | Historial: selección múltiple para eliminar varios vuelos (`delSel`)     | Se elimina un vuelo a la vez, desde su detalle                                                                            |
| F3  | Historial: exportar a CSV (`exportar`)                                   | Bases de datos exporta a Excel (todos los vuelos, sin los filtros del Historial)                                          |
| F4  | Reporte de operaciones por rango de fechas, imprimible y CSV (`repBody`) | Estadísticas va por mes; el Historial filtra por mes                                                                      |
| F5  | Pantalla «Documentos»: todos los adjuntos y la biblioteca (`dirv.docs`)  | Cada adjunto se ve en su vuelo, servicio o tripulante; certificaciones y reportes tienen su propia lista                  |
| F6  | Horas: aviso arriba con todas las alertas de todos (`horasPanel`)        | Control de horas resalta en ámbar y rojo y permite ordenar                                                                |
| F7  | Horas: tiempo por aeronave de toda la flota y matriz piloto × aeronave   | El panel de cada piloto trae su tiempo por aeronave; Estadísticas, el de la flota en el mes (no año/total)                |
| F8  | Restaurar un respaldo (`restaurar`, `restArch`)                          | No implementado: pendiente de Duvan ([ADR-0013](../decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md)) |

## Pantallas

| Función del prototipo                        | Dónde está en la app                         | Estado y respaldo                                                                                                  |
| -------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Menú lateral                                 | Menú según el rol                            | cambiada ([ADR-0002](../decisiones/ADR-0002-base-de-datos.md): roles piloto, director y admin)                     |
| Fecha y relojes Colombia / UTC (`tick`)      | Encabezado                                   | mejorada ([ADR-0015](../decisiones/ADR-0015-mejoras-1.md))                                                         |
| Indicadores del mes (`kpis`)                 | —                                            | **FALTA** (F1)                                                                                                     |
| Registrar vuelo, con todos sus campos        | `/vuelo`                                     | mejorada ([ADR-0006](../decisiones/ADR-0006-registro-de-vuelo.md): avisos antes de guardar)                        |
| Al guardar, ir al Historial                  | `/vuelo` queda limpio y confirma             | cambiada ([ADR-0006](../decisiones/ADR-0006-registro-de-vuelo.md), decisión 7)                                     |
| Medidores día, quincena, mes, trimestre, año | `/horas`                                     | mejorada ([ADR-0007](../decisiones/ADR-0007-panel-y-control-de-horas.md))                                          |
| Historial anual por mes o trimestre móvil    | `/horas`                                     | cambiada ([ADR-0007](../decisiones/ADR-0007-panel-y-control-de-horas.md): dos columnas, sin alternar)              |
| Banner de alertas de horas                   | `/direccion/horas`                           | **FALTA** (F6)                                                                                                     |
| Tiempo por aeronave y piloto × aeronave      | `/horas` (por piloto)                        | **FALTA** en parte (F7)                                                                                            |
| Tarjeta por aeronave con barra               | `/mantenimiento` (tabla con estado en texto) | cambiada ([ADR-0005](../decisiones/ADR-0005-patron-pantallas.md), [ADR-0015](../decisiones/ADR-0015-mejoras-1.md)) |
| Registrar servicio e historial de servicios  | `/mantenimiento/:aeronaveId`                 | mejorada ([ADR-0008](../decisiones/ADR-0008-servicios-y-combustible.md): editar y eliminar)                        |
| Historial de vuelos                          | `/historial` y `/mis-vuelos`                 | mejorada (filtros, totales y detalle)                                                                              |
| Selección múltiple y eliminar                | `/historial/:id` (uno a uno)                 | **FALTA** la selección múltiple (F2)                                                                               |
| Exportar CSV                                 | —                                            | **FALTA** (F3)                                                                                                     |
| Dirección protegida con código de 4 dígitos  | Inicio de sesión y rol                       | cambiada ([ADR-0002](../decisiones/ADR-0002-base-de-datos.md), decisión 6)                                         |
| Configuración: alta y baja de aeronaves      | `/mantenimiento` (admin)                     | cambiada ([ADR-0005](../decisiones/ADR-0005-patron-pantallas.md), Fase 3.2)                                        |

## Dirección de operaciones

| Función del prototipo                               | Dónde está en la app                          | Estado y respaldo                                                                                                                       |
| --------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Tablero: tripulantes, certificados, alertas, filtro | `/direccion` y `/direccion/tripulantes/:id`   | mejorada ([ADR-0005](../decisiones/ADR-0005-patron-pantallas.md))                                                                       |
| Programación: programada, cumplida y automática     | `/direccion/programacion`, `/mi-programacion` | mejorada ([ADR-0009](../decisiones/ADR-0009-programacion-de-tripulaciones.md))                                                          |
| Modificar datos de vuelo                            | `/historial/:id/editar`                       | mejorada ([ADR-0006](../decisiones/ADR-0006-registro-de-vuelo.md))                                                                      |
| Documentos                                          | Repartidos por vuelo, servicio y tripulante   | **FALTA** la pantalla única (F5)                                                                                                        |
| Control de horas                                    | `/direccion/horas`                            | mejorada ([ADR-0007](../decisiones/ADR-0007-panel-y-control-de-horas.md))                                                               |
| Reporte por rango de fechas y CSV                   | —                                             | **FALTA** (F4)                                                                                                                          |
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
| Reporte de operaciones por rango (HTML)            | —                                    | **FALTA** (F4)                                                                                 |
| Historial de vuelos (CSV)                          | —                                    | **FALTA** (F3)                                                                                 |
| Libro «base de datos» (XLSX)                       | Bases de datos → Exportar a Excel    | cambiada ([ADR-0013](../decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md)) |
| Respaldo (JSON)                                    | Respaldos                            | mejorada ([ADR-0013](../decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md)) |
| Importar Excel (control, horas, programación)      | Aerocivil → Importar Excel           | cambiada: no crea aeronaves ([ADR-0014](../decisiones/ADR-0014-importacion-de-excel.md))       |
| Datos fijos en el código (empresa, revisión, OACI) | Configuración y tabla de aeropuertos | mejorada: editables                                                                            |
| Librerías por CDN                                  | Dependencias de npm                  | cambiada ([ADR-0014](../decisiones/ADR-0014-importacion-de-excel.md): sin SheetJS)             |
