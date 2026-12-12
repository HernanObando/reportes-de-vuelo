# ADR-0020: Referencia horaria de cada vuelo (COL o UTC)

- **Estado:** Aceptada (corrección de Darío, 2026-12-12). Migración pendiente de aplicar con su aprobación.
  Pendiente: cómo tratan los reportes de la Aerocivil los vuelos en UTC (ver «Pendiente»).
- **Fecha:** 2026-12-12
- **Fase:** 9.3a
- **Relacionados:** [ADR-0002](ADR-0002-base-de-datos.md), [ADR-0006](ADR-0006-registro-de-vuelo.md),
  [ADR-0019](ADR-0019-bitacora-de-pilotos.md), [ADR-0010](ADR-0010-reportes-aerocivil-excel.md)

## Contexto

Hasta ahora las cuatro horas del vuelo (`hora_encendido`, `hora_apagado`, `hora_despegue`,
`hora_aterrizaje`, tipo `time`) se entendían siempre como hora local de Colombia (ADR-0002). Pero los
vuelos **nacionales** se reportan en hora local Colombia y los **internacionales o fuera del país en
UTC**. La bitácora (ADR-0019) necesita la hora del día para calcular la noche, así que tiene que saber en
qué referencia está cada vuelo.

Quién usa la hora del día hoy:

- **Horas y fatiga:** no. Usan la fecha y `tiempo_total_min`.
- **Bitácora:** sí. Para la noche (18:00–06:00) y para el orden de los vuelos de un renglón.
- **Reportes de la Aerocivil (control de vuelos):** escriben las horas tal cual y ordenan por fecha y
  hora de encendido. Esta decisión no los cambia.
- **Historial y detalle:** muestran las horas tal cual.

## Decisiones

1. Columna nueva **`vuelos.referencia_horaria`**: `'COL'` o `'UTC'`, obligatoria, por defecto `'COL'`.
   Los vuelos que ya existen quedan en COL. La migración solo agrega (va en
   `20261212150000_bitacora_de_pilotos.sql`, todavía sin aplicar).
2. **Las horas se guardan tal como se reportan**, junto con su referencia. La app no las reescribe.
3. **La fecha del vuelo es la reportada.** No se cambia automáticamente al convertir.
4. **Conversión centralizada** en `src/domain/referenciaHoraria.ts` (100 % de cobertura). Colombia =
   **UTC − 5 h** todo el año (no tiene horario de verano):
   - `horaEnColombia(hora, referencia)`: 13:10 UTC → 08:10 COL; 02:00 UTC → 21:00 COL (da la vuelta al
     día). Se usa para la noche de la bitácora: 18:00–06:00 COL = 23:00–11:00 UTC, y el cruce de
     medianoche da lo mismo con cualquiera de las dos referencias.
   - `minutosEnColombiaDesdeLaFecha(hora, referencia)`: para ordenar los vuelos de una misma fecha. No da
     la vuelta al día: 02:00 UTC = −180 (21:00 COL del día anterior), así que va antes que un vuelo de
     las 08:00 COL de esa fecha.
   - `referenciaSugerida(origen, destino)`: UTC si el origen o el destino es un código OACI completo que
     no empieza por «SK»; si no, COL.
   - Las pruebas comprueban que **el mismo vuelo reportado en COL y en UTC da la misma bitácora** (todos
     en COL, todos en UTC o mezclados).
5. **Registrar y editar vuelo:** selector «Horas reportadas en: Hora local Colombia (COL) / UTC (Z)», por
   defecto COL. Al registrar, mientras el usuario no lo elija a mano, sigue al origen y al destino (UTC si
   alguno no es «SK…», COL si los dos lo son). Si se elige a mano, se respeta; si no coincide con la
   ruta, el campo lo explica. Al editar se conserva la referencia guardada. Junto a cada hora se ve «COL»
   o «UTC» (también para lectores de pantalla).
6. **Historial:** el detalle del vuelo muestra «Horas reportadas en» y cada hora con su referencia
   («08:10 UTC»). La lista no muestra horas, solo tiempos, así que no cambia. El Excel del Historial
   tiene una columna «Referencia» justo después de las cuatro horas. («Mis vuelos» ya no exporta desde
   ADR-0019.)
7. **Importación de Excel:** el libro CONTROL VUELOS no trae referencia (ni columna ni texto), así que
   los vuelos importados quedan en COL (valor por defecto de la columna).

## Pendiente (decisión de Darío)

**Reportes de la Aerocivil.** Hoy el Excel de control de vuelos (y el PDF, que dibuja ese libro) escribe
taxi-in, despegue, aterrizaje y taxi-out tal como están guardados y ordena los vuelos por fecha y hora de
encendido. Con vuelos en UTC, esas horas saldrían en UTC sin indicarlo. Opciones:

- **A. Convertir a hora Colombia en el reporte** (UTC − 5 h, sin cambiar la fecha). La columna queda
  homogénea, pero no coincide con lo escrito en la hoja de vuelo.
- **B. Escribir las horas tal como se reportaron y anotar «Horas en UTC» al inicio de OBSERVACIONES** de
  ese vuelo. Coincide con la hoja de vuelo y la plantilla no cambia. **Recomendada.**
- En los dos casos: ordenar los vuelos del día por hora Colombia (`minutosEnColombiaDesdeLaFecha`).

El de horas de pilotos y el de programación no usan la hora del día: no cambian.

## Consecuencias

- La regla de la base que exige que los tiempos cuadren con las horas (con cruce de medianoche) sigue
  igual: una diferencia de horas no depende de la referencia.
- La exportación de «Bases de datos» y el respaldo llevan las horas tal cual. El respaldo incluye la
  columna nueva; la exportación de Bases de datos no la muestra todavía.
- La lista del Historial se sigue ordenando por la hora de encendido guardada. Con vuelos COL y UTC el
  mismo día, el orden dentro de ese día puede no ser cronológico.
