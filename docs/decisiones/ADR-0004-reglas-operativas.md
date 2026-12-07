# ADR-0004: Reglas operativas: programación, combustible, mantenimiento y vencimientos

- **Estado:** Aceptada
- **Fecha:** 2026-12-03
- **Fase:** 2.2 — Reglas de negocio en `src/domain`
- **Código:** `src/domain/programacion.ts`, `combustible.ts`, `mantenimiento.ts`, `vencimientos.ts`
- **Pruebas:** junto a cada archivo, más `src/domain/paridad-operativa.test.ts` contra el prototipo

## Contexto

Igual que en el ADR-0003: funciones puras (sin React, sin E/S) y probadas, en minutos enteros, con paridad
frente al prototipo (`docs/legacy/reportes_vuelo.html`, números de línea de ese archivo). La fecha de "hoy"
entra siempre como parámetro: ninguna regla lee el reloj.

## Decisiones tomadas en esta fase (Darío)

1. **Horas de aeronave con el tiempo de vuelo:** despegue → aterrizaje, como `acHours` (l. 115). Coincide con
   la vista `aeronaves_minutos_vuelo` de la base. Las horas de tripulación siguen con el tiempo total
   (ADR-0002, decisión 1).
2. **Vencimientos con historial:** solo alerta el certificado más reciente de cada grupo.
   - Médico y cada curso fijo: por tipo.
   - Chequeos: por aeronave + posición.
   - Simulador y curso de tierra: por equipo.
   - Otros cursos: por nombre.
   - Al agrupar no se distinguen mayúsculas ni espacios al inicio o al final.
   - Si hay empate de fecha, gana el de vencimiento más lejano.

   El prototipo no tenía historial: un solo médico y una fecha por curso fijo, y en las listas cada fila
   generaba su alerta.

3. **Orden de pilotos en la propuesta automática:** alfabético por nombre. `proponerProgramacion` recibe la
   lista ya ordenada; la pantalla de programación la ordena así (Fase 6).
4. **Combustible heredado sin tipo, en galones o en libras:** no se inventa el tipo. El vuelo se migra con el
   combustible vacío y una nota en `observaciones` con el valor original y su unidad (Fase 9). **Pendiente de
   que Duvan lo confirme.** Así se respeta la restricción `vuelos_combustible_con_tipo` de la base. El caso de
   libras se agregó después, con el mismo criterio (decisión de Darío, antes de la Fase 3.1).
5. **Programación del copiloto al registrar un vuelo:** ya la escribe el trigger `sincronizar_programacion`
   (security definer, probado en la Fase 1.2). Pone VUELO al piloto y al copiloto, salvo en los vuelos
   importados, como `syncProg`. En la Fase 4 solo falta mostrar el aviso de LIBRE o VACACIONES, que
   calcula `efectoDeVueloEnProgramada`.

## 1. Programación de tripulaciones (`programacion.ts`)

| Regla                                                                                                         | Función nueva                    | Prototipo                            |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------ |
| Estados: vuelo, reserva, libre, simulador, escuela_tierra, blanco, vacaciones, operaciones; vacío = `null`    | `ESTADOS_PROGRAMACION`           | `EST` (l. 329)                       |
| Valores del prototipo → nuevos: vacío → null, VUELO/ESCUELA → vuelo (P12), desconocido → blanco               | `estadoDesdePrototipo`           | `getS` (l. 334)                      |
| Descanso: ≥ 9 días en periodos de 2 o más y un periodo ≥ 3 (**decisión de Darío; ya no es la del prototipo**) | `revisarDescanso`                | reemplaza `restCheck` (l. 335–336)   |
| Máximo 5 asignaciones consecutivas: VUELO, ESCUELA DE TIERRA, SIMULADOR y RESERVA                             | `maximoAsignacionesConsecutivas` | `ASG`, `MAXC`, `maxRun` (l. 344–345) |
| Candidatos de programación del mes                                                                            | `candidatosDeProgramacion`       | `candProg` (l. 346–350)              |
| Propuesta automática                                                                                          | `proponerProgramacion`           | `autoProg` (l. 351–359)              |
| Días con vuelo reportado (vuelos y horas importadas)                                                          | `diasConVueloReportado`          | `fDias` (l. 339)                     |
| Cumplida = ajuste manual > día con vuelo reportado (VUELO) > programado                                       | `calcularCumplida`               | `getC` (l. 340), `cumRaw` (l. 555)   |
| "!" = día con vuelo reportado que quedó con otro estado; cambios = días distintos de lo programado            | `calcularCumplida`               | vista de programación (l. 386)       |
| Registrar un vuelo deja el día en VUELO; avisa si estaba LIBRE o VACACIONES                                   | `efectoDeVueloEnProgramada`      | `syncProg` (l. 575–578)              |

**OPERACIONES no cuenta como asignación:** no está en `ASG` (l. 344). Tampoco cuentan LIBRE, BLANCO, VACACIONES
ni el día vacío; todos cortan la racha.

### Regla de descanso (reemplaza la paridad con `restCheck`)

**Diferencia intencional con el prototipo**, decidida por Darío (Mejoras 2, 6 de diciembre de 2026). La regla
anterior (un bloque de 3 más 3 pares de días LIBRE) queda **sin efecto**: rechazaba meses con descanso suficiente
(por ejemplo 3 + 3 + 3).

**CUMPLE** si los días de descanso del mes **en periodos de 2 o más días seguidos suman 9 o más** y existe **al
menos un periodo de 3 o más días**.

- Descanso es **LIBRE** y **VACACIONES** (libre de toda actividad de la compañía); seguidos forman un mismo periodo.
- Los periodos largos cuentan completos (10 días seguidos = 10). Más descanso **nunca** es incumplimiento.
- Los días sueltos no suman al mínimo, pero no penalizan.
- Se mira solo el mes: un periodo no se continúa con el mes anterior ni con el siguiente.
- Vale igual para la programada y la cumplida.

| Caso                                            | Resultado           |
| ----------------------------------------------- | ------------------- |
| 3 + 2 + 2 + 2 y 3 días sueltos (12 de descanso) | cumple (9 contados) |
| 10 días LIBRE seguidos                          | cumple              |
| 3 + 3 + 3                                       | cumple              |
| 15 días de VACACIONES seguidos y 4 LIBRE        | cumple              |
| 8 días en periodos                              | no cumple           |
| solo periodos de 2, sin ninguno de 3            | no cumple           |
| 9 días con sueltos y menos de 9 en periodos     | no cumple           |

Todo lo que `restCheck` daba por bueno sigue cumpliendo (prueba de 4000 meses aleatorios): la regla nueva solo
es más amplia.

**Propuesta automática:**

1. Candidatos (orden del prototipo):
   - 5 bloques de trabajo de 1 a 5 días, alternados con los patrones de descanso 3-2-2-2, 2-3-2-2, 2-2-3-2 y
     2-2-2-3.
   - El primer bloque va de 1 a 5 días; los demás días de trabajo se reparten entre los otros 4 bloques,
     girando cuál recibe un día más.
2. Para cada piloto se copian sus VACACIONES sobre cada candidato y se revisan las dos reglas. Con la regla de
   descanso actual las vacaciones son descanso, así que en meses de 28 a 31 días **todos** los candidatos cumplen.
3. Se elige el candidato válido número `(i × 13 + 3) mod válidos`, donde `i` es el índice del piloto en la
   lista. Si no hay ninguno válido, se aplica el mismo cálculo sobre todos los candidatos y el piloto se
   reporta como "no puede cumplir por sus vacaciones".
4. Los días VUELO con `(día0 + i) mod 7 = 3` pasan a RESERVA.

El resultado es **determinista**: depende solo de las entradas, incluido el **orden** de los pilotos. En el
prototipo ese orden era el de alta en la base; en la app será alfabético por nombre (decisión 3, Fase 6).

## 2. Combustible (`combustible.ts`)

| Regla                                                                                  | Función nueva               | Prototipo              |
| -------------------------------------------------------------------------------------- | --------------------------- | ---------------------- |
| Densidades: Jet A1 6,7 lb/gal, AVGAS 6 lb/gal                                          | `DENSIDAD_LB_POR_GAL`       | `DENS` (l. 429)        |
| Conversión lb ↔ gal                                                                    | `aLibras`, `librasAGalones` | `cbCalc` (l. 433)      |
| Consumido = total − remanente; antes de tanquear = total − tanqueado; todo en lb y gal | `calcularCombustible`       | `cbCalc` (l. 433)      |
| Lectura de números: coma decimal; vacío = nulo; negativo o no numérico = inválido      | `leerNumeroCombustible`     | `num` (l. 430)         |
| Formato antiguo `{tipo, t, r, u}` (t = total)                                          | `combustibleDesdePrototipo` | `cbNorm` (l. 432)      |
| Tanqueado del mes por aeronave                                                         | `tanqueadoDelMes`           | `fuelMes` (l. 448–451) |

Validaciones (`validarCombustible`, prototipo `cbRead` l. 441–445), en este orden:

| Error                          | Regla                                                            | Mensaje del prototipo                                                              |
| ------------------------------ | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| (válido, sin datos)            | Sin tipo y sin ningún valor                                      | —                                                                                  |
| `tipo_requerido`               | Hay valores pero no tipo                                         | "Combustible: seleccione el tipo (Jet A1 o AVGAS)."                                |
| `total_y_remanente_requeridos` | Falta el total o el remanente, o algún valor no es un número ≥ 0 | "Combustible: ingrese el total en la aeronave y el remanente (números positivos)." |
| `remanente_supera_total`       | Remanente > total (en lb, tolerancia 1e-9)                       | "El remanente no puede superar el total en la aeronave."                           |
| `tanqueado_supera_total`       | Tanqueado > total (en lb, tolerancia 1e-9)                       | "Lo tanqueado no puede superar el total en la aeronave."                           |

**Tanqueado del mes:**

- Solo cuentan los vuelos del mes con tanqueado mayor que 0.
- Tanqueado en **galones sin tipo**: no se puede convertir, así que no se suma y se cuenta aparte. En la
  base no existirá (decisión 4): la regla queda para paridad y por si llegan datos así.
- Tanqueado en **libras sin tipo**: se suma a las libras pero no a los galones, igual que el prototipo. Tampoco
  existirá en la base (decisión 4): la regla queda para paridad y por si llegan datos así.
- Salen todas las aeronaves (también las que no tanquearon), ordenadas por matrícula.

## 3. Mantenimiento (`mantenimiento.ts`)

- **Horas totales** = horas iniciales + tiempo de **vuelo** de sus vuelos (decisión 1; `acHours`, l. 115).
- **Vista de mantenimiento** (l. 146):
  - Desde el último servicio = total − base de servicio.
  - Restante = intervalo − desde el último servicio.
  - Porcentaje de la barra con tope de 100.
- **Alerta:**
  - Rojo si restante < 0 (vencido).
  - Ámbar si restante < 10 % del intervalo, incluido restante = 0.
  - Verde en otro caso.
- **Intervalos:** 50 h y 100 h (3000 y 6000 min).
- **Registrar un servicio** pone la base de servicio en las horas totales actuales. Ya lo hace el trigger
  `actualizar_servicio_base` (Fase 1.2).
- **Lectura de duraciones** (`minutosDeDuracion` en `tiempos.ts`; sirve para las horas de aeronave y para el
  tiempo visual y de instrumentos del vuelo). Devuelve minutos; vacío = 0; inválido = nulo. Regla de Darío
  (7 de diciembre de 2026, H-04), porque el teclado numérico del iPhone no tiene «:»:
  - solo dígitos: los **dos últimos son los minutos** (`0200` → 2:00, `130` → 1:30, `125030` → 1250:30);
  - con **1 o 2 dígitos son solo minutos** (`45` → 0:45);
  - con «:» (`2:00`), o con «.» o «,» y exactamente dos dígitos (`2.00`); `2.5` se rechaza para que no se
    lea como dos horas y media;
  - minutos de 00 a 59; si pasan, el campo lo dice.

## 4. Vencimientos de tripulación (`vencimientos.ts`)

| Regla                                                                                                                                              | Función nueva           | Prototipo                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ----------------------------------------------------- |
| Suma de meses con ajuste a fin de mes (31-ene + 1 = 28/29-feb)                                                                                     | `sumarMeses`            | `addM` (l. 157)                                       |
| Médico y chequeo: fecha + 6 o 12; simulador + 6; CRM, Ditching, Evacuación, Mercancías peligrosas + 24; otros: meses del usuario; tierra: no vence | `fechaDeVencimiento`    | `medVenc` (l. 163), `RV` (l. 161), `cwItems` (l. 193) |
| Rojo si venció; rojo si vence en ≤ 1 mes (salvo otros cursos); ámbar si vence en ≤ 2 meses                                                         | `estadoDeVencimiento`   | `cwSt` (l. 164)                                       |
| Nombre de cada ítem                                                                                                                                | `etiquetaDeCertificado` | `cwItems` (l. 191–193)                                |
| Alertas de un tripulante (médico, chequeos, simulador, cursos fijos, otros)                                                                        | `alertasDeTripulante`   | `cwItems` (l. 191–193)                                |
| Alertas de todos: tripulantes por cargo y nombre; rojo primero; luego por fecha                                                                    | `alertasDeTodos`        | tablero de operaciones (l. 194–195)                   |
| Solo el certificado más reciente de cada grupo                                                                                                     | `certificadosVigentes`  | (decisión 2, nuevo)                                   |

"Vence hoy" todavía no está vencido: en los cursos normales es rojo ("vence en 1 mes o menos") y en otros
cursos es ámbar.

## Diferencias intencionales con el prototipo

1. **Historial de certificados:** solo alerta el más reciente de cada grupo (decisión 2). La prueba de paridad
   lo documenta con dos chequeos del mismo avión: el prototipo daba dos alertas y ahora da una.
2. **VUELO/ESCUELA = VUELO** (decisión P12). El prototipo ya lo trataba igual al mostrarlo y al contar
   asignaciones.
3. **Horas de aeronave en minutos:** `hmIn` devolvía horas decimales (ADR-0002, decisión 4). Además, `hmIn`
   leía un número sin «:» como horas enteras (`1250` → 1250 h); desde H-04 es 12:50 y las 1250 horas se
   escriben `125000` (decisión de Darío; la prueba de paridad documenta la diferencia).
4. **Chequeo sin efecto en `candProg`:** el prototipo descarta repartos con un bloque de trabajo de más de 5
   días, pero eso nunca ocurre: con 20 días como máximo, cada bloque es de 5 o menos. Se omitió; la prueba de
   paridad confirma que los candidatos son los mismos.
5. **La fecha de hoy es un parámetro:** el prototipo la leía del reloj en `cwSt` (`hoyB`).
6. **Orden alfabético en español:** matrículas (`tanqueadoDelMes`) y nombres (`alertasDeTodos`) se ordenan con
   `localeCompare(…, 'es')`. El prototipo no indicaba idioma y usaba el del navegador; así el orden no
   depende del equipo.

`fuelMes` descarta las filas con `x` (l. 449). Esas filas son las horas importadas de Excel, que solo existen
en `fh()` (l. 330) y nunca llegan a `flights()`; `tanqueadoDelMes` recibe solo vuelos, así que no hace falta
ese filtro.

## Pruebas de paridad

- **Referencia literal:** `src/domain/__legacy__/prototipo-operativo.ts`, con 59 líneas en 31 bloques
  copiados tal cual. Un script comprobó que cada línea es idéntica a la del HTML; el HTML solo se leyó.
- **Entorno simulado, sin modificar las funciones:**
  - Para `autoProg` y `syncProg`: el diálogo (`askp`), el guardado (`put`) y el aviso (`toast`).
  - Para `cbRead`: el DOM (`$`).
  - Para `cwSt` y `cwItems`: el reloj, con el reloj simulado de Vitest.
- **Qué se compara:**
  - `maxRun` en 4000 meses aleatorios; de `restCheck`, solo que todo lo que daba por bueno sigue cumpliendo
    (la regla de descanso ya no es la del prototipo).
  - `candProg` y `autoProg` en meses de 28, 29, 30 y 31 días. `autoProg` se compara **sin vacaciones previas**:
    con ellas la regla nueva acepta más candidatos y la elección difiere a propósito.
  - `getC`, `cumRaw` y `fDias`, con vuelos, copilotos y horas importadas.
  - `syncProg` con cada estado previo.
  - `num`, `cbNorm` + `cbCalc` (3000 casos), `cbRead` (4000 formularios) y `fuelMes`.
  - `acHours` y `hmIn`.
  - `addM` (2024–2030, de −3 a +36 meses), `medVenc`, `RV`, `cwSt` (3 fechas de hoy) y `cwItems`
    (300 tripulantes).
- **Casos escritos a mano:** lo que vive dentro del HTML de las vistas y no se puede aislar sin modificarlo:
  - El "!" y los cambios de la programación (l. 386).
  - La alerta de la vista de mantenimiento (l. 146).
  - El orden del tablero de operaciones (l. 194–195).
