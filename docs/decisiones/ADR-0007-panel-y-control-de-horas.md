# ADR-0007 — Panel de horas y control de horas (Fase 5.1)

Estado: aceptada. Sigue el patrón de [ADR-0005](ADR-0005-patron-pantallas.md) y usa las reglas de
[ADR-0003](ADR-0003-reglas-horas.md): horas con el **tiempo total** (encendido → apagado), minutos enteros,
límites de 9 / 50 / 90 / 270 / 1000 h y estado verde (< 50 %), ámbar (≥ 50 %) y rojo (≥ 100 %).

## Qué se hizo

- Pantalla **Horas** (`/horas`, módulo `horas`):
  - el piloto ve **solo** sus horas; el director y el admin eligen un piloto o copiloto activo;
  - horas del día, la quincena, el mes, el trimestre (3 meses seguidos que terminan en el mes de la fecha) y
    el año, cada una con su barra, el límite al lado y el estado **escrito** (no solo de color);
  - nivel de fatiga general (el límite más exigido);
  - fecha de referencia elegible (por defecto hoy en Bogotá);
  - historial del año: horas de cada mes con barra y estado, total anual y días del mes que pasaron de 9 h;
  - tiempo por aeronave (total y de vuelo) en el periodo elegido.
- **Control de horas** en Dirección (`/direccion/horas`, director y admin): tabla de todos los pilotos y
  copilotos activos con los 5 periodos y su estado; se ordena por cualquier columna; ámbar y rojo resaltados;
  cada nombre abre su panel con la misma fecha (`/horas?tripulante=<id>&fecha=<AAAA-MM-DD>`).
- Sin cambios en la base de datos.

## Reglas (solo en `src/domain`)

- `panelHoras.ts`: `rangosDePeriodos`, `perteneceAlPeriodo`, `ventanaDeHoras`, `resumenDeHoras`,
  `calcularPanelHoras` y `tiempoPorAeronave`.
- `controlHoras.ts`: `calcularControlHoras` y `ordenarControl`.
- El panel y el control usan la **misma** función (`resumenDeHoras`, que llama a `registrosDeHoras`,
  `acumularHoras`, `evaluarLimites` y `nivelDeFatiga`), así que sus cifras coinciden siempre.
- Las **horas importadas** siguen la regla de `fh()`: no cuentan en un mes en el que el tripulante tiene
  vuelos registrados. En el tiempo por aeronave salen en una fila aparte, sin aeronave y sin tiempo de vuelo.
- Las pantallas no calculan: los hooks (`useCalculosDeHoras`) llaman a `src/domain`.

## Rendimiento: cómo se consultan los datos

- Una sola consulta por **ventana de fechas**: desde el 1 de noviembre del año anterior (el trimestre móvil
  de enero lo necesita) hasta el fin del año. Son meses completos, que es lo que pide la regla de las horas
  importadas.
- Solo seis columnas de `vuelos` (fecha, piloto, copiloto, aeronave, tiempo total y tiempo de vuelo) y tres
  de `horas_importadas`, filtradas por rango de fechas (`vuelos` tiene el índice `vuelos_fecha_idx`;
  `horas_importadas` solo tiene el único por tripulante y fecha, pero es una tabla pequeña).
- La API devuelve máximo 1000 filas por consulta: el service pide **páginas de 1000** con `.range()`,
  ordenadas por fecha e id, hasta que una venga incompleta.
- La clave de caché depende de la ventana, no del día: cambiar la fecha dentro del año no vuelve a consultar,
  y el panel y el control comparten la misma consulta. La clave empieza por la de `vuelos`, así que registrar,
  editar o eliminar un vuelo refresca las horas.
- El piloto recibe solo sus filas (RLS), así que para él la consulta es pequeña. El director y el admin
  reciben los vuelos de todo el año: una compañía con unos miles de vuelos al año son pocas páginas.
- **Si algún día pesa demasiado** (decenas de miles de vuelos al año), el siguiente paso sería una función
  de base de datos que devuelva horas ya sumadas por tripulante y día (parecida a `horas_para_limites`, sin
  la restricción de 2 tripulantes). No hace falta ahora: habría que mostrar el SQL y esperar aprobación.

## Decisiones

1. **Solo pilotos y copilotos activos** en el selector y en el control (los operadores, despachadores e
   inactivos no llevan control de horas).
2. **Un solo criterio de color** (verde < 50 %, ámbar ≥ 50 %, rojo ≥ 100 %) en periodos, meses y nivel de
   fatiga. El prototipo usaba ámbar desde el 80 % en el panel (ver `limites.ts`).
3. **Porcentajes sin redondear hacia arriba:** se muestra el entero hacia abajo (80,99 % → 80 %), como en
   los avisos del registro de vuelo.
4. **Trimestre móvil mes a mes en el historial del año** (decisión de Darío tras la prueba manual): junto
   a las horas de cada mes hay una columna con el trimestre que termina en ese mes (el mes y los dos
   anteriores, también de noviembre y diciembre del año anterior), con barra y estado frente a 270 h. Como
   el prototipo (`tris`), pero como columnas y no como alternancia. En el mes de la fecha de referencia
   coincide con el trimestre del resumen.
5. **Estado en texto** en cada periodo, mes y tripulante (insignia con símbolo y palabra), y barras con
   `role="progressbar"` y su lectura en texto (`BarraProgreso`, en `src/shared/ui`).
6. **Permisos:** la seguridad real es RLS (el piloto solo lee sus vuelos y sus horas importadas). La
   pantalla además ignora `?tripulante=` si el usuario es piloto y no ofrece el selector.

## Verificación contra la base real (Fase 5.1)

Bloque SQL de prueba con `raise exception` al final (todo se deshizo; después `vuelos` = 2 e `horas_importadas`
= 0, como antes). Se insertaron temporalmente 2 vuelos (uno del piloto de prueba, otro del copiloto) y 2 horas
importadas (una de cada uno) y se hizo la misma consulta de la app (ventana del año):

| Usuario  | Vuelos que ve                                  | Horas importadas que ve |
| -------- | ---------------------------------------------- | ----------------------- |
| Piloto   | 3 (2 existentes + el suyo); 0 de otros pilotos | 1 (la suya); 0 ajenas   |
| Director | 4 (todos)                                      | 2 (todas)               |
| Admin    | 4 (todos)                                      | 2 (todas)               |

## Decisiones de Darío tras la prueba manual de la Fase 5.1

1. Claves foráneas de `vuelos`: pendientes de la confirmación de Duvan.
2. **Solo pilotos y copilotos activos** en el selector y el control (confirmado).
3. **Trimestre móvil mes a mes** en el historial del año (decisión 4 de arriba).
4. **Porcentaje mostrado hacia abajo** (confirmado). El **estado se calcula con el valor exacto**, no con el
   porcentaje mostrado: 5399 de 5400 min es 99,98 %, se ve "99 %" y es ámbar (no rojo); 2699 de 5400 es 49,98 %,
   se ve "49 %" y es verde. Pruebas: `limites.test.ts` (valores límite) y `horas.test.tsx` (pantalla).
