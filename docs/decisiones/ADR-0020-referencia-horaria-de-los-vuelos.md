# ADR-0020: Referencia horaria de cada vuelo (COL o UTC)

- **Estado:** Aceptada (corrección de Darío, 2026-12-12, y su cambio del mismo día: sin sugerencia automática,
  referencia obligatoria al registrar y reportes de la Aerocivil sin cambios). Migración aplicada a la base
  el 12-dic-2026 con su aprobación.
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
- **Reportes de la Aerocivil (control de vuelos):** escriben las horas tal cual. Solo cambia el orden
  interno de los vuelos del día (decisión 8).
- **Historial y detalle:** muestran las horas tal cual.

## Decisiones

1. Columna nueva **`vuelos.referencia_horaria`**: `'COL'` o `'UTC'`, obligatoria, por defecto `'COL'`.
   Los vuelos que ya existen quedan en COL. La migración solo agrega (va en
   `20261212150000_bitacora_de_pilotos.sql`, aplicada el 12-dic-2026).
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
   - `minutoDeOrdenEnColombia` y `compararRecientesPrimero`: claves de orden por hora Colombia (sin hora,
     al final del día o primero en el Historial).
   - Las pruebas comprueban que **el mismo vuelo reportado en COL y en UTC da la misma bitácora** (todos
     en COL, todos en UTC o mezclados).
5. **Registrar y editar vuelo, sin automatizar** (cambio de Darío, 12-dic-2026): selector «Horas reportadas
   en» con «(Elige)», «Hora local Colombia (COL)» y «UTC (Z)».
   - Al **registrar** un vuelo nuevo no hay opción preseleccionada ni sugerencia por los aeropuertos (se
     quitó la sugerencia de UTC para códigos que no empiezan por «SK» y su texto explicativo). Si no se
     escoge, el formulario no guarda y muestra «Escoge si las horas son locales (COL) o UTC».
   - Al **editar** se conserva la referencia guardada.
   - Junto a cada hora se ve «COL» o «UTC» cuando ya se escogió (también para lectores de pantalla).
   - En la base el valor por defecto `'COL'` se mantiene para los vuelos que ya existían y para la
     importación.
6. **Historial:** el detalle del vuelo muestra «Horas reportadas en» y cada hora con su referencia
   («08:10 UTC»). La lista no muestra horas; se ordena por fecha descendente y, dentro del día, por hora
   de encendido **en Colombia** (decisión de Darío). El Excel del Historial tiene una columna «Referencia»
   justo después de las cuatro horas. («Mis vuelos» ya no exporta desde ADR-0019.)
7. **Importación de Excel:** el libro CONTROL VUELOS no trae referencia (ni columna ni texto), así que
   los vuelos importados quedan en COL (valor por defecto de la columna).

8. **Reportes de la Aerocivil: no cambian** (decisión de Darío, 12-dic-2026). El Excel de control de
   vuelos y su PDF escriben taxi-in, despegue, aterrizaje y taxi-out tal como se reportaron, sin
   convertir y sin ninguna nota de UTC en OBSERVACIONES: lo importante es el tiempo reportado. Solo se
   ordenan los vuelos del día por hora de encendido en Colombia (un vuelo sin hora de encendido sigue
   primero, como antes). El de horas de pilotos y el de programación no usan la hora del día.
9. **Exportación «Bases de datos»:** la hoja Vuelos tiene la columna «Referencia» (COL o UTC) después de
   las cuatro horas.

## Consecuencias

- La regla de la base que exige que los tiempos cuadren con las horas (con cruce de medianoche) sigue
  igual: una diferencia de horas no depende de la referencia.
- La exportación de «Bases de datos» y el respaldo llevan las horas tal cual, con su referencia.
- La lista del Historial pide los vuelos a la base por fecha y hora guardada y la app los reordena dentro
  de cada día por hora Colombia. Con más de 1000 vuelos en la consulta, el corte lo sigue haciendo la base
  por fecha.
