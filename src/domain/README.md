# src/domain

Reglas de negocio puras, **sin React ni acceso a base de datos**: cálculo de horas y límites
(día, quincena, mes, trimestre, año), niveles de fatiga, descansos, asignaciones consecutivas,
conversión de combustible, vigencias de certificados, etc.

- Solo funciones puras (misma entrada → misma salida, sin efectos secundarios).
- Cada regla con sus pruebas en Vitest junto al archivo (`*.test.ts`).
- Las horas se manejan en minutos enteros.

Implementado (Fase 2.1, ver `docs/decisiones/ADR-0003-reglas-horas.md`):

- `tiempos.ts`: horas `HH:MM`, cruce de medianoche, formatos y validación de tiempos del vuelo; `relojDeVuelo`
  (fecha corta en español, hora de Colombia y hora UTC en 24 h, encabezado de la app).
- `horas.ts`: horas por tripulante y periodo, minutos por día, quincenas y semanas.
- `limites.ts`: límites, estado verde/ámbar/rojo y nivel de fatiga.
- `__legacy__/prototipo.ts`: copia literal de funciones del prototipo, solo para las pruebas de
  paridad (`paridad.test.ts`). No usar desde la aplicación.

Implementado (Fase 2.2, ver `docs/decisiones/ADR-0004-reglas-operativas.md`):

- `programacion.ts`: estados, descanso, asignaciones consecutivas, cumplida y propuesta automática.
- `combustible.ts`: densidades, conversión, consumo, validaciones y tanqueado del mes.
- `mantenimiento.ts`: horas de la aeronave, próximo servicio y alerta; lectura de "1250:30"; «faltan para el
  próximo servicio» (`faltanDesdeBase`, `baseDesdeFaltan`, Mejoras 1).
- `vencimientos.ts`: suma de meses, vencimientos por tipo, alertas de tripulación.

Implementado (Fase 4.1, ver `docs/decisiones/ADR-0006-registro-de-vuelo.md`):

- `avisosVuelo.ts`: avisos previos al guardar un vuelo (LIBRE o VACACIONES, límites alcanzados al 100 % y
  límites cercanos desde el 50 %); descuenta el vuelo que se edita.
- `historialVuelos.ts` (Fase 4.2): filtros y totales del historial de vuelos.

Implementado (Fase 5.1, ver `docs/decisiones/ADR-0007-panel-y-control-de-horas.md`):

- `panelHoras.ts`: rangos de los periodos, ventana de consulta, panel de horas de un tripulante (historial del
  año, días sobre 9 h) y tiempo por aeronave.
- `controlHoras.ts`: horas de todos los tripulantes frente a los límites y orden de la tabla.

Fase 5.2 (ver `docs/decisiones/ADR-0008-servicios-y-combustible.md`):

- `mantenimiento.ts`: orden del historial de servicios, base de servicio tras editar o eliminar y validación
  del servicio (fecha, horas H:MM, notas).
- `combustible.ts`: `tanqueadoDelMes` (ya existía) alimenta la pantalla de combustible del mes.

Fase 6 (ver `docs/decisiones/ADR-0009-programacion-de-tripulaciones.md`):

- `programacion.ts`: además, `alternarEstado` (pintar y deshacer), `letraDelDia` y `diasVueloSinVueloReal`.
- `__legacy__/prototipo-operativo.ts`: copia literal para `paridad-operativa.test.ts`. No usar desde
  la aplicación.

Fase 7.1 (ver `docs/decisiones/ADR-0010-reportes-aerocivil-excel.md`):

- `reportesAerocivil.ts`: datos de los libros de Excel para la Aerocivil (filas de CONTROL DE VUELOS,
  horas y nivel de fatiga de HORAS, letras de PROGRAMACIÓN programada y cumplida), grupos de 5 pilotos por
  hoja, títulos y nombres de archivo; «Capt.» antes del nombre de pilotos y copilotos, aeronaves que llevan
  hoja en CONTROL y nombre de la hoja nueva de una aeronave sin hoja en la plantilla.

Fase 7.2 (ver `docs/decisiones/ADR-0011-reportes-aerocivil-pdf.md`): en `reportesAerocivil.ts`, las hojas del
mes que van al PDF (la del mes y sus hojas extra), el título del PDF, su nombre de archivo (`.pdf`) y el mensaje
cuando no hay datos.

Fase 7.3 (ver `docs/decisiones/ADR-0012-festivos-cartas-y-archivo.md`):

- `plantillas.ts`: mapa de las plantillas de Excel (hojas, celdas, filas y columnas). Solo datos.
- `festivos.ts`: festivos de Colombia de cualquier año (Ley 51 de 1983 y Ley 2578 de 2026), festivos del mes y
  domingo o festivo.
- `cartas.ts`: texto de las cartas (fecha larga, destinatario, asunto, párrafos, tablas), horas certificadas de
  un piloto o copiloto en un periodo (horas voladas por aeronave) y estadística del mes (indicadores y tablas por aeronave, por tipo de vuelo
  y por tripulante).

Fase 8.1 (ver `docs/decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md`):

- `estadisticas.ts`: los últimos 12 meses, la comparación mes a mes y «Detalle · mes» por tripulante (quincenas,
  mes, vuelos y días de vuelo). Usa `estadisticaDelMes` de `cartas.ts` para las cifras del mes.
- `respaldos.ts`: tablas y contenido del respaldo, nombre del archivo, tamaño legible y archivos de Storage sin
  fila (huérfanos).
- `exportacion.ts`: las seis tablas de «Bases de datos» y los nombres de hoja válidos en Excel.

Fase 8.2 (ver `docs/decisiones/ADR-0014-importacion-de-excel.md`):

- `importacionLectura.ts`: de las celdas de un libro a vuelos, horas y días de programación; detección del tipo de
  libro y de las hojas; nombres normalizados (sin «Capt.», tildes ni mayúsculas).
- `importacion.ts`: la vista previa de la importación (cruce con aeronaves, tripulantes y aeropuertos, duplicados,
  combustible sin tipo, conflictos) y la carga que recibe la base.
