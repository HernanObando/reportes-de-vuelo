# ADR-0019: Bitácora de horas de pilotos (Fase 9.3a)

- **Estado:** Aceptada (decisiones de Darío, 2026-12-12). Migración pendiente de aplicar con su aprobación.
- **Fecha:** 2026-12-12
- **Fase:** 9.3a
- **Relacionados:** [ADR-0002](ADR-0002-base-de-datos.md), [ADR-0003](ADR-0003-reglas-horas.md),
  [ADR-0007](ADR-0007-panel-y-control-de-horas.md), [ADR-0017](ADR-0017-paridad-fase-9-2b.md),
  [ADR-0020](ADR-0020-referencia-horaria-de-los-vuelos.md)

## Contexto

ADR-0017 dejó pendiente el formato propio de bitácora del piloto: «Mis vuelos» exportaba las columnas del
historial. Darío entregó el formato definitivo, `docs/plantillas/Formato Bitacora horas pilotos.xlsx`: una
hoja (`Hoja1`, A1:X16) con 11 renglones de datos (filas 3 a 13) y las filas TOTAL (14), TOTAL ANTERIOR (15) y
GRAN TOTAL (16). La plantilla no tiene celda para el nombre del piloto ni para el periodo.

## Decisiones

### Dónde está

1. La bitácora está en **Horas**: una tabla en pantalla con los renglones y los totales, y el botón
   **«Bitácora (Excel)»**. El piloto ve y descarga solo la suya; el director y el administrador eligen al
   piloto con el selector «Tripulante» de la misma página.
2. **«Exportar a Excel» sale de «Mis vuelos»** (reemplaza la decisión 4 de ADR-0017 para el piloto). El
   Historial de Dirección conserva su exportación. «Mis vuelos» indica que la bitácora está en «Horas».
3. Periodo: **un mes** (por defecto el actual) **o un rango de fechas**.

### Renglones y columnas

4. **Un renglón por fecha (la reportada en el vuelo) y aeronave.** Los vuelos del renglón se ordenan por
   hora Colombia (encendido, o despegue si falta; un vuelo en UTC se pasa a hora Colombia, ADR-0020) y las
   ETAPAS se encadenan: `SKGY - SKPE - SKGY`. Si un vuelo no sale de donde llegó el anterior se separa con
   « / » (`SKGY - SKPE / SKBO - SKGY`). Otra aeronave el mismo día es
   otro renglón.
5. **MARCA, CLASE, TIPO, MARCA MOTOR y H.P.** salen de la aeronave. Se agregan a `aeronaves` las columnas
   `marca`, `clase` (`Bimo` o `Mono`), `tipo`, `marca_motor` y `hp` (todas opcionales) y se editan en
   Mantenimiento. Si una aeronave de la bitácora no tiene marca, clase o tipo, la pantalla lo avisa.
6. **La columna depende del papel del piloto en ese vuelo:** como copiloto → R Día, S Noche, T Instrum.; como
   piloto → AUTÓNOMO U Día, V Noche, W Instrum.
7. **Día, noche e instrumentos:**
   - El tiempo visual va a Día y el de instrumentos a Instrum.
   - **NOCHE** = minutos de vuelo (despegue a aterrizaje) entre las **18:00 y las 06:00** hora de Colombia,
     también al cruzar la medianoche. Los dos límites son constantes en un solo lugar
     (`INICIO_DE_LA_NOCHE` y `FIN_DE_LA_NOCHE` en `src/domain/bitacora.ts`).
   - Un vuelo reportado en **UTC** se pasa antes a hora Colombia (UTC − 5 h): la noche es 23:00–11:00
     UTC y el mismo vuelo reportado en COL o en UTC da la misma bitácora (ADR-0020).
   - Los minutos nocturnos se descuentan primero del visual y luego de instrumentos.
   - **Noche completa** (decisión de Darío): NOCHE lleva todos los minutos nocturnos aunque visual +
     instrumentos no los cubran (por ejemplo, un vuelo sin visual ni instrumentos registrados).
8. **X TIEMPO TOTAL** = suma del tiempo total del reporte (encendido a apagado).
9. SIMULADOR (M), ESCUELA (N a Q) y OBSERVACIONES quedan en blanco en los renglones, pero están en el mapa de
   celdas (`PLANTILLA_BITACORA` en `src/domain/plantillas.ts`) y sus totales salen de las horas previas.

Ejemplos de Darío (piloto):

| Vuelo (despegue–aterrizaje) | Visual / Instr. | Día   | Noche | Instrum. |
| --------------------------- | --------------- | ----- | ----- | -------- |
| 17:30–18:40                 | 01:10 / 00:00   | 00:30 | 00:40 | —        |
| 05:20–06:30                 | 01:10 / 00:00   | 00:30 | 00:40 | —        |
| 40 min nocturnos            | 00:50 / 00:20   | 00:10 | 00:40 | 00:20    |
| 23:40–00:50 (cruza)         | 00:00 / 00:00   | —     | 01:10 | —        |

### Hojas y totales

10. Más de 11 renglones → hojas adicionales idénticas. En cada hoja: **TOTAL** = suma de esa hoja; **TOTAL
    ANTERIOR** = todo lo anterior a esa hoja; **GRAN TOTAL** = TOTAL + TOTAL ANTERIOR, por columna.
11. TOTAL ANTERIOR de la primera hoja = **horas previas** + vuelos de la app **después de la fecha de corte y
    antes del periodo**. Los vuelos de la fecha de corte o antes no se suman: ya están en las horas previas
    (en la bitácora de papel).
12. Formatos: tiempos `HH:MM`, totales de más de 24 h como `[h]:mm` (duración que Excel suma), fechas
    `DD/MM/AAAA`. En los renglones un tiempo en cero queda en blanco; los totales siempre se escriben.
13. **Nombre del piloto y periodo** (la plantilla no tiene celda): van en el nombre del archivo
    (`BITACORA_HORAS_<Nombre>_<2026-12>.xlsx` o `..._<desde>_a_<hasta>.xlsx`), en el nombre de la hoja
    (`<Nombre> 2026-12`, máximo 31 caracteres, con ` (2)`, ` (3)`… en las hojas extra) y en el encabezado de
    impresión («Bitácora de horas — <Nombre> — diciembre de 2026»). Las celdas de la plantilla no cambian.

### Horas previas

14. Tabla nueva **`horas_previas_tripulante`**: una fila por piloto o copiloto, con **fecha de corte** y los
    minutos de cada columna de la bitácora (copiloto día/noche/instrumentos, autónomo día/noche/instrumentos,
    simulador, escuela, tiempo total). Todo es opcional y vale 0 por defecto. ESCUELA tiene **cuatro**
    columnas (doble comando día, solo, noche, instrum. sim.), una por columna de la plantilla.
15. El director y el administrador las registran en la ficha del tripulante (Dirección → Tripulación), con
    campos `HH:MM`. El piloto las ve en **Mis Datos** sin poder cambiarlas. RLS y auditoría como las demás
    tablas; está en `TABLAS_DEL_RESPALDO`. Al borrar el tripulante se borran en cascada.

### Vuelos por verificar

16. Un vuelo sin hora de despegue o de aterrizaje (por ejemplo, importado de los Excel de la compañía) **se
    cuenta sin noche** y sale en «Vuelos por verificar» con fecha, aeronave, ruta y enlace al vuelo. El
    director lo corrige editando el vuelo con lo que informe el piloto.

## No incluido

- Las **horas importadas** (`horas_importadas`, totales por día sin vuelo ni aeronave) no entran en la
  bitácora: no tienen etapas, aeronave ni despegue/aterrizaje. Si hacen falta, van en las horas previas.
- No se agregó configuración de página ni anchos de columna a la plantilla (no se pidió).

## Consecuencias

- Migración `20261212150000_bitacora_de_pilotos.sql`: solo agrega (5 columnas opcionales en `aeronaves` y la
  tabla nueva). **Mientras no esté aplicada, la app de Darío no debe correr desde esta rama**: Mantenimiento
  y Horas consultan las columnas nuevas.
- Orden con la Fase 9.2d: la migración de retención (`20261210120000`, ADR-0018) tampoco está aplicada y vive
  solo en su rama. Si se aplica primero esta, la de 9.2d queda con fecha anterior a la última aplicada: habrá
  que renombrarla con una fecha nueva o aplicarla con `--include-all`. Se decide al unir las ramas.
- La pantalla lee todos los vuelos del piloto hasta el fin del periodo para calcular TOTAL ANTERIOR. Con
  muchos años de datos convendrá sumar en la base.
