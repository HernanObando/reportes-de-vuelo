# ADR-0009 — Programación de tripulaciones (Fase 6)

Estado: aceptada. Sigue el patrón de [ADR-0005](ADR-0005-patron-pantallas.md). Las reglas viven en
`src/domain/programacion.ts` (100 % de cobertura). Referencia del prototipo: `xv.prog`, `paint`, `paintC`,
`getS`, `getC`, `getCe`, `fDias`, `autoProg`, `resetC`, `restCheck` y `maxRun`.

## Qué se hizo

- **Dirección → Programación** (`/direccion/programacion`, director y admin), con selector de mes y dos
  pestañas:
  - **Programada:** pilotos y copilotos activos (orden alfabético por nombre) × días del mes con la letra del
    día de la semana. Se elige un estado y se tocan días; tocar de nuevo con el mismo estado deja el día
    vacío. Por tripulante, en texto: días de descanso contados, periodos, si cumple el descanso (y qué le falta) y
    el máximo de asignaciones seguidas. «Generar propuesta automática» con confirmación (reemplaza el mes y
    conserva VACACIONES). Los VUELO programados en días ya pasados sin vuelo
    registrado se señalan con «?» y borde rojo (pendiente de ADR-0006).
  - **Cumplida:** programada + días con vuelo reportado como VUELO + ajustes del director (prioridad).
    Tocar un día lo ajusta (borde dorado); tocar de nuevo con el mismo estado vuelve al valor calculado.
    «!» si un día con vuelo quedó con otro estado. Resumen por tripulante (VUELO cumplidos / programados y
    cambios) y «Restablecer cumplida» con confirmación.
- **Mi programación** (`/mi-programacion`, entrada de menú del piloto; decisión P7): su programada y su
  cumplida del mes, en solo lectura.

## Decisiones

1. **Sin migración.** `programacion_dias` ya separa `estado_programado` (la programada) y `estado_cumplido`
   (el ajuste manual de la cumplida). La cumplida efectiva no se guarda: se calcula con `calcularCumplida`.
   La base exige al menos uno de los dos estados: una fila que queda sin ninguno se borra.
2. **Guardado por lote.** Cada toque cambia la pantalla al instante y queda pendiente; **800 ms después
   del último toque** se guarda todo junto. Por lote, como máximo cuatro upserts (por columna: primero los que
   ponen un estado y luego los que vacían, para que una fila nunca quede un instante sin estados) y un borrado
   por tripulante. Cada upsert lleva **solo su columna**: la programada no pisa el ajuste de la cumplida
   ni al revés. También se guarda al cambiar de mes o de pestaña, antes de la propuesta o del
   restablecimiento y al salir de la pantalla; el navegador avisa si se cierra con cambios sin guardar. Un
   lote espera al anterior. Si la base lo rechaza, se descartan esos cambios, se vuelve a lo guardado y se
   muestra el error. La pantalla dice siempre si hay cambios sin guardar, si está guardando o si todo está
   guardado.
3. **Pintar la programada (decisión de Darío):** tocar con el mismo estado deja el día vacío. El `paint` del
   prototipo siempre pintaba.
4. **VUELO sin vuelo real (decisión de Darío):** solo días **anteriores a hoy**.
5. **Días con vuelo** (como `fDias`): vuelos del mes como piloto o copiloto y horas importadas en meses
   sin vuelos (regla de `registrosDeHoras`).
6. **Quiénes aparecen:** pilotos y copilotos **activos**. El prototipo (`pils()`) no filtraba inactivos; se
   sigue el prompt y la decisión 5.1. La propuesta reparte según ese orden alfabético.
7. **Colores y letras del prototipo**, con dos ajustes por contraste (4,5:1): VACACIONES `#d0457a` →
   `#cc4277` y OPERACIONES `#3d8c8c` → `#378080`, con letra blanca; RESERVA y BLANCO llevan letra oscura.
   Cada casilla tiene su nombre accesible («Ana, día 5: LIBRE (ajustado)»).
8. **Restablecer cumplida** quita los ajustes de los tripulantes de la tabla (activos), como `resetC`.

## Regla de descanso (Mejoras 2): reemplaza a la del prototipo

Decisión de Darío; el detalle y los casos están en [ADR-0004](ADR-0004-reglas-operativas.md). La paridad con
`restCheck` queda reemplazada **para esta regla**. En pantalla:

- **Programada:** «✔ Cumple / ✖ No cumple el descanso: N días contados de M de descanso · periodos …» y, si no
  cumple, qué falta (días en periodos de 2 o más; un periodo de 3 o más).
- **Cumplida** (también en Mi programación): el descanso **solo se menciona si no cumple**. Se entendió «quedó por
  debajo del mínimo» como no cumplir la regla, sea por días o por no tener un periodo de 3.
- Se quitó el aviso «No cumplen todas las reglas por sus vacaciones»: las vacaciones son descanso, así que la
  propuesta ya no puede fallar por ellas.

## Verificación contra la base real

Bloque SQL que siempre termina con una excepción (se deshace todo), en marzo de 2027 (sin datos). Director:
insertó 3 filas de PRUEBA Piloto y PRUEBA Copiloto; un upsert de solo la columna `estado_cumplido` conservó
`estado_programado` (`2027-03-01: vuelo/libre`). Piloto: ve sus 3 filas y 0 ajenas; `insert` y `upsert`
rechazados por RLS; `update` y `delete` 0 filas; sus filas quedaron intactas. Después: las mismas 4 filas de
antes y 0 en marzo de 2027.

## Pendiente

- Excel y PDF de la programación: Fase 7.
