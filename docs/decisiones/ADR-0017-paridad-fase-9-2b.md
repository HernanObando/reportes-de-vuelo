# ADR-0017: Funciones que faltaban frente al prototipo (Fase 9.2b)

- **Estado:** Aceptada (decisiones de Darío, 2026-12-08). Pendiente de su prueba manual.
- **Fecha:** 2026-12-08
- **Fase:** 9.2b
- **Relacionados:** [PARIDAD.md](../pruebas/PARIDAD.md), [ADR-0003](ADR-0003-reglas-horas.md),
  [ADR-0005](ADR-0005-patron-pantallas.md), [ADR-0007](ADR-0007-panel-y-control-de-horas.md)

## Contexto

La revisión de paridad (Fase 9.2) encontró funciones del prototipo que la app no tenía. Darío aprobó F1, F3,
F5, F6 y F7; descartó F2 y, por ahora, F4; F8 queda pendiente de Duvan. No hay cambios en la base ni en la RLS.

## Decisiones

1. **F1, indicadores del mes:** van arriba del Tablero de operaciones, con su propio selector de mes. Un
   tripulante cuenta como ámbar o rojo si lo estuvo **en algún día del mes** (el mes en curso, hasta hoy); cada
   uno cuenta una vez, con su peor estado. Las aeronaves muestran su estado de hoy.
2. **F6, alertas de horas:** debajo de los indicadores, a hoy, con los cinco límites y un enlace al panel de
   cada tripulante. Mismo criterio de siempre: ámbar desde el 50 %, rojo desde el 100 %.
3. **F7, horas por aeronave:** en Control de horas, con selector de periodo y la misma fecha de referencia. En
   la flota cada vuelo cuenta una vez; en la tabla piloto × aeronave cuenta para piloto y copiloto. Las horas
   importadas no traen aeronave y van en una columna aparte.
4. **F3, exportar el historial:** a Excel (no CSV), en el Historial de Dirección y en «Mis vuelos» del piloto
   (solo los suyos, por la RLS), con los filtros elegidos y todos los vuelos que los cumplen. Los tiempos van como duración `[h]:mm`.
5. **F5, Documentos:** pestaña de Dirección con los adjuntos de vuelos, mantenimiento y certificados. El filtro
   «tipo» es el origen del documento. El mes usa la fecha del vuelo, del servicio o del certificado; el filtro
   de aeronave solo aplica a vuelos y mantenimiento, y el de tripulante a vuelos y certificados. Solo lectura.

## Pendiente

- **Formato de bitácora del piloto:** el archivo de «Mis vuelos» usa por ahora las mismas columnas del
  historial. Darío definirá más adelante un formato propio de bitácora (decisión del 2026-12-08).
  **Resuelto en [ADR-0019](ADR-0019-bitacora-de-pilotos.md) (Fase 9.3a):** la bitácora está en «Horas» y
  «Mis vuelos» ya no exporta.

## Consecuencias

- La pantalla de Documentos lee completas las tablas de adjuntos, vuelos, servicios y certificados, y filtra en
  el navegador. Con muchos años de datos convendrá filtrar en la base.
