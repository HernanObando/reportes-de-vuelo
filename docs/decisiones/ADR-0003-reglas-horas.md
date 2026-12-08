# ADR-0003: Reglas de tiempos, horas, límites y fatiga

- **Estado:** Aceptada (aplica decisiones de negocio confirmadas en el ADR-0002)
- **Fecha:** 2026-12-03
- **Fase:** 2.1 — Reglas de negocio en `src/domain`
- **Código:** `src/domain/tiempos.ts`, `src/domain/horas.ts`, `src/domain/limites.ts`
- **Pruebas:** junto a cada archivo, más `src/domain/paridad.test.ts` contra el prototipo

## Contexto

El prototipo (`docs/legacy/reportes_vuelo.html`) mezcla estas reglas con la interfaz y con el estado
global. Aquí quedan como funciones puras (sin React, sin E/S) y probadas, en minutos enteros. Las fechas son
de calendario (`YYYY-MM-DD`) en hora de Colombia.

## Organización

| Archivo      | Contenido                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------- |
| `tiempos.ts` | Horas `HH:MM`, diferencias con cruce de medianoche, formatos y validación de los tiempos del vuelo. |
| `horas.ts`   | Registros de horas por tripulante, acumulados por periodo, minutos por día, quincenas y semanas.    |
| `limites.ts` | Límites (en un solo lugar), umbrales, estado por límite y nivel de fatiga.                          |

## Reglas y su origen en el prototipo

Los números de línea son de `docs/legacy/reportes_vuelo.html`.

### 1. Tiempos de un vuelo (`tiempos.ts`)

| Regla                                                                       | Función nueva          | Prototipo                               |
| --------------------------------------------------------------------------- | ---------------------- | --------------------------------------- |
| Hora `HH:MM` de 24 h (00:00–23:59, dos dígitos en la hora) → minutos        | `parsearHora`          | `m` (l. 105)                            |
| Diferencia fin − inicio; si es negativa se suman 1440 (23:30 → 01:00 = 90)  | `diferenciaMinutos`    | `diff` (l. 107)                         |
| Minutos → `HH:MM` sin límite de 24 h (45 → `00:45`, 75030 → `1250:30`)      | `formatearDuracion`    | `hm` (l. 108)                           |
| Minutos → `HH:MM` (90 → `01:30`)                                            | `formatearHora`        | `hmS` (l. 455)                          |
| Fecha de hoy en Colombia                                                    | `fechaEnBogota`        | `hoyB`                                  |
| Tiempo total = encendido → apagado; tiempo de vuelo = despegue → aterrizaje | `calcularTiemposVuelo` | `guardar` (l. 252–253), `calc` (l. 251) |

Validaciones de tiempos, en el orden del prototipo; se devuelve la primera que falla:

| Error nuevo                 | Regla                                                                                  | Prototipo y mensaje original                                                            |
| --------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `hora_invalida`             | Las 4 horas deben ser `HH:MM` de 24 h                                                  | `guardar` / `guardaEdit`: "Ingrese todas las horas en formato 24 h (HH:MM, ej. 14:35)." |
| `vuelo_supera_total`        | Tiempo de vuelo ≤ tiempo total                                                         | `guardar` / `guardaEdit`: "El tiempo de vuelo no puede superar el tiempo total."        |
| `condicion_invalida`        | Visual e instrumentos son opcionales (vacío = 0); si se escriben, duración (ver abajo) | `readCond` (l. 425): "Tiempo Visual e Instrumentos: use formato 24 h (HH:MM)."          |
| `condiciones_superan_total` | Visual + instrumentos ≤ tiempo total                                                   | `readCond` (l. 426): "Visual + Instrumentos (…) no puede superar el tiempo total…"      |

#### Cómo se escriben y se muestran los tiempos (decisión de Darío, 7 de diciembre de 2026, H-04)

Muchas personas usan la app y no hay que explicarles reglas. Cada tiempo se escribe en una casilla con dos
partes y los dos puntos fijos, `[HH] : [MM]` (comportamiento del campo en el ADR-0005). Una sola lógica en
`tiempos.ts` y un solo campo (`CampoTiempo`) para los diez campos de tiempo de la app.

|                  | Hora del día (00:00–23:59)               | Duración (horas sin límite)         |
| ---------------- | ---------------------------------------- | ----------------------------------- |
| Parte de horas   | 2 dígitos; al segundo pasa a los minutos | las cifras que haga falta (`25159`) |
| Parte de minutos | 00–59                                    | 00–59                               |
| Parte sin llenar | se completa con `00` al salir            | se completa con `00` al salir       |
| Las dos vacías   | falta                                    | 0                                   |

- Al pegar en cualquiera de las dos partes se reparte: `10:00`, `1250:30`, `10.00` o `1000` (sin separador, los
  dos últimos son los minutos). Con punto o coma se exigen dos dígitos: `12.5` no se adivina.
- Mensajes: «La hora va de 00 a 23», «Los minutos van de 00 a 59» y, si falta una hora, «Escribe la hora como
  HH:MM, por ejemplo 10:00».
- Se sigue guardando en minutos (las horas del día, como `HH:MM`).
- La app muestra todos los tiempos con dos dígitos o más en la hora (`02:00`, `00:45`, `1250:30`): formularios,
  tablas, totales, paneles, mantenimiento, historial, estadísticas, bases de datos y cartas.
- **Pendiente para la Fase 9:** los formatos de las plantillas Excel y PDF de la Aerocivil (`h:mm`, `[h]:mm`)
  y el del Excel de «Bases de datos» no se cambiaron; se revisan con los formatos definitivos.
- Diferencias con el prototipo: `hm()` no rellenaba la hora; y `hmIn()` leía `1250` como 1250 horas. Tecleado
  en la parte de horas sigue siendo 1250 horas, pero un texto `1250` sin separar (pegado) es `12:50` (las
  pruebas de paridad lo documentan).

Otras validaciones del registro de vuelo encontradas en `guardar` / `guardaEdit` que **no** son de tiempos y
quedan para la fase de registro de vuelo:

- Aeronave, piloto y tipo de vuelo obligatorios.
- Piloto distinto de copiloto.
- Origen y destino OACI `^[A-Z]{4}$`.
- Combustible (`cbRead`).

### 2. Horas por tripulante (`horas.ts`)

| Regla                                                                                                               | Función nueva                    | Prototipo                                               |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------- |
| Cuentan los vuelos como piloto **o** copiloto                                                                       | `registrosDeHoras`               | `hAgg` (l. 614)                                         |
| Base de horas: **tiempo total** (encendido → apagado)                                                               | `registrosDeHoras`               | `fh` (l. 330) con `state.hb = "total"` (l. 422)         |
| Horas importadas de Excel solo en los meses en que el tripulante **no** tiene ningún vuelo (como piloto o copiloto) | `registrosDeHoras`               | `fh`: clave `"YYYY-MM\|piloto"`                         |
| Un vuelo cuenta completo en su `fecha`, aunque cruce la medianoche                                                  | `acumularHoras`, `minutosPorDia` | `hrs` (l. 360): `d[+f.fecha.slice(8)-1] += f.vuelo`     |
| Día: la fecha de referencia                                                                                         | `acumularHoras`                  | `hCalc` (l. 617): `x.d === ref`                         |
| Quincena: 1–15 si el día de referencia es ≤ 15; si no, 16 a fin de mes                                              | `acumularHoras`                  | `hCalc` (l. 617)                                        |
| Mes: mes calendario completo                                                                                        | `acumularHoras`                  | `hCalc` (l. 617)                                        |
| Trimestre: el mes de referencia y los 2 anteriores (cruza años: enero = nov + dic + ene)                            | `acumularHoras`                  | `hCalc` (l. 615 y 617)                                  |
| Año: año calendario completo (también los meses posteriores a la referencia, como el prototipo)                     | `acumularHoras`                  | `hCalc` (l. 617): `x.d.startsWith(y)`                   |
| Minutos de cada día del mes                                                                                         | `minutosPorDia`                  | `hrs` (l. 360)                                          |
| Días del mes (febrero bisiesto)                                                                                     | `diasDelMes`                     | `dim` (l. 332)                                          |
| Semanas del reporte de horas: 1–7, 8–14, 15–21, 22–fin de mes                                                       | `semanasDelMes`                  | `fillHoras` (l. 499): `W=[[0,7],[7,14],[14,21],[21,n]]` |
| Quincena 1 y 2 de un mes                                                                                            | `quincenasDelMes`                | `fatiga` / `fillHoras`: `sm(d,0,15)`, `sm(d,15,n)`      |

### 3. Límites y nivel de fatiga (`limites.ts`)

- **Límites** (`LIMITES_MIN`): día 9 h (540 min), quincena 50 h (3000), mes 90 h (5400), trimestre 270 h
  (16200), año 1000 h (60000). Mismos valores que `LIM` (l. 612).
- **Estado por límite:** verde < 50 %, ámbar ≥ 50 % y < 100 %, rojo ≥ 100 %.
  - La comparación es con enteros: exactamente 50 % es ámbar y exactamente 100 % es rojo.
  - `porcentaje` se entrega sin redondear.
- **Nivel de fatiga general:** el límite más exigido de los 5 (mayor proporción usada), con su estado y
  porcentaje. Si hay empate gana el primero en el orden día, quincena, mes, trimestre, año.

## Diferencias intencionales con el prototipo

Las cuatro primeras salen de decisiones confirmadas en el ADR-0002 y están documentadas también en
`limites.ts` y en `paridad.test.ts`.

1. **Umbral ámbar del panel de horas:** 80 % → **50 %**.
   - El prototipo usaba 80 % en `hCls` (l. 619) y 50 % en el nivel de fatiga del Excel (`fatiga`, l. 494).
   - Ahora hay un solo criterio (decisión 2).
2. **Nivel de fatiga con 5 límites:** el Excel (`fatiga`, `LIMD` l. 493) solo miraba el día máximo del mes, las
   dos quincenas y el mes. Ahora también cuentan trimestre y año (decisión 3).
3. **Base de horas fija en el tiempo total:** el prototipo permitía `state.hb = "vuelo"`; ahora es siempre el
   tiempo total (decisión 1).
4. **Horas en minutos enteros:** también aplica a las aeronaves (decisión 4; fuera de esta fase).
5. **Entradas inválidas en formatos:**
   - `hm` y `hmS` aceptaban `null` (devolvían `—` o vacío) y daban textos sin sentido con negativos.
   - `formatearDuracion` y `formatearHora` exigen minutos enteros ≥ 0 y lanzan `RangeError`.
   - Mostrar `—` cuando no hay dato queda en la interfaz.

## Pruebas de paridad

- **Referencia literal:** `src/domain/__legacy__/prototipo.ts` contiene 18 líneas copiadas tal cual del archivo
  legado: `m`, `diff`, `hm`, `hmS`, `flights`, `fh`, `dim`, `hrs`, `sm`, `LIMD`, `fatiga`, `LIM`, `hAgg`, `hCalc`,
  `hPct` y `hCls`.
  - Un script comprobó que cada línea es idéntica a la del HTML. El HTML solo se leyó.
  - Para aislarlas sin cambiarlas se envuelven en una función que recibe `state`.
  - El archivo está excluido de Prettier, ESLint, TypeScript y la cobertura.
- **Comparación** (`paridad.test.ts`):
  - **Tiempos:** todas las horas de 00:00 a 23:59 y pares de horas.
  - **Formatos y calendario:** de 0 a 200 000 minutos; días del mes de 2000 a 2100.
  - **Horas por periodo:** acumulados de cada día entre octubre de 2025 y febrero de 2027 para 3 pilotos con
    datos generados (vuelos, copilotos y horas importadas, que entran o se descartan).
  - **Minutos por día** de cada mes.
  - **Nivel de fatiga del Excel** con sus mismos 3 límites.
- **Casos escritos a mano:** `guardar`, `guardaEdit`, `readCond`, `fillHoras` y `hoyB` dependen del DOM, del
  XML de la plantilla o de la hora actual y no se pueden aislar sin modificarlos. Sus reglas se prueban con
  casos escritos a mano en `tiempos.test.ts` y `horas.test.ts`.

## Pendiente para otras fases

- **Panel de horas (Fase 5):** acumulados por mes y trimestres móviles del año, y días por encima del límite
  diario (`meses`, `tris`, `diasSobre` de `hCalc`).
- **Horas de aeronave (Fases 3 y 5):** lectura de `H:MM` sin límite (`hmIn`, l. 91), ahora en minutos con `minutosDeDuracion` (ver arriba).
- **Registro de vuelo (Fase 4):** validaciones que no son de tiempos (lista arriba).
- **Pregunta para la Fase 7 (Excel de horas):** con 5 límites, qué valores usar en la hoja mensual.
  - El prototipo usaba el día máximo del mes y las dos quincenas.
  - Falta decidir qué trimestre y qué año corresponden: por ejemplo, al cierre del mes.
