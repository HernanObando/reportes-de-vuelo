# Hallazgos de la prueba completa

Errores de la aplicación encontrados por la prueba automática (`npm run e2e`) o por la prueba manual
(`PRUEBA-MANUAL-COMPLETA.md`). Aquí **no se corrigen**: se anotan con los pasos para reproducirlos y
se corrigen en una tarea aparte.

**Estado:** H-01, H-02 y H-03 están **corregidos** (cada uno en su commit, con una prueba unitaria o de
componente que habría detectado el error). La corrida 8 lo confirma: pasan las 109 pruebas.
**H-04** (encontrado por Darío en un iPhone real) también está **corregido**.

Formato de cada hallazgo:

- **Dónde:** módulo y pantalla.
- **Pasos:** qué hacer, en orden.
- **Esperado / Obtenido:** qué debería pasar y qué pasa.
- **Prueba:** nombre de la prueba automática (si la hay) y captura del informe.
- **Gravedad:** alta (datos o reportes equivocados, o una función principal que no sirve), media
  (función secundaria que no sirve), baja (texto o diseño).

## Corridas

Todas contra la base real, el 6 de diciembre de 2026. Después de cada corrida se comprobó, con una
consulta de solo lectura, que no quedaron datos de la prueba y que los datos de prueba de Darío
(tripulantes PRUEBA, HK900, HK901, SKAR y sus vuelos, programación y servicios) quedaron idénticos:
mismos conteos y misma huella del contenido. HK902 no existe en la base.

| Corrida | Pasaron | Fallaron | No corrieron | Datos de Darío | Restos E2E | Notas                                                                       |
| ------- | ------- | -------- | ------------ | -------------- | ---------- | --------------------------------------------------------------------------- |
| 1       | 68      | 12       | 29           | iguales        | ninguno    | Errores de la prueba (etiquetas, matrícula de la importación).              |
| 2       | 71      | 10       | 28           | iguales        | ninguno    | Errores de la prueba (Observaciones, «1 fila cargada»).                     |
| 3       | 92      | 7        | 10           | iguales        | ninguno    | Aparece H-01 (editar vuelo).                                                |
| 4       | 99      | 6        | 4            | iguales        | ninguno    | Errores de la prueba (contador de cambios, nombre de la hoja de Excel).     |
| 5       | 102     | 5        | 2            | iguales        | ninguno    | Error de la prueba (lectura de celdas combinadas).                          |
| 6       | 103     | 5        | 1            | iguales        | ninguno    | H-01, H-02 y un error de la prueba pendiente (hoja «MAR» de programación).  |
| 7       | 105     | 4        | 0            | iguales        | ninguno    | Solo fallan H-01 y H-02. Primera vez que corren los 3 PDF mensuales: pasan. |
| 8       | 109     | 0        | 0            | iguales        | ninguno    | Después de corregir H-01, H-02 y H-03: pasan todas.                         |

En la corrida 7 la prueba ya busca las hojas «MAR» y «MAR (2)» de los libros de programación, y por
fin corrió la prueba de los 3 PDF mensuales (control, horas y cumplida), que pasó.

La corrida 8 se hizo con las tres correcciones (commits `ec9d9c2`, `396e418` y `b37099a`): 109
pruebas pasaron en 4,8 minutos y la limpieza dejó la base sin datos de la prueba.

## Hallazgos

### H-01 · Editar vuelo no deja guardar: las horas cargan con segundos

- **Dónde:** Historial → un vuelo → Editar.
- **Gravedad:** alta. No se puede corregir un vuelo sin volver a escribir las cuatro horas.
- **Pasos:**
  1. Registra un vuelo (por ejemplo, encendido 10:00, apagado 11:00).
  2. Abre Historial, entra al vuelo y pulsa «Editar».
  3. Cambia solo las observaciones y pulsa «Guardar cambios».
- **Esperado:** se guarda y sale «Vuelo actualizado correctamente.»
- **Obtenido:** las horas aparecen como `10:00:00`, `11:00:00`… y cada una muestra «Escribe la hora
  como HH:MM, en formato de 24 horas.». El vuelo no se guarda.
- **Causa:** la base devuelve las horas con segundos (`HH:MM:SS`) y
  `src/features/vuelos/services/vuelosService.ts` las pasaba tal cual al formulario
  (`src/features/vuelos/components/esquemaVuelo.ts`), que solo acepta `HH:MM`.
- **Prueba:** `08-historial.e2e.ts` › «editar un vuelo» (falló en las corridas 3 a 7; pasa en la 8).
- **Estado: corregido** en el commit `ec9d9c2` («Corrige H-01: editar vuelo con horas de la base»).
  La nueva función `horaDeLaBase` (`src/domain/tiempos.ts`) convierte `HH:MM:SS` en `HH:MM`, y el
  servicio de vuelos la usa con las cuatro horas antes de llenar el formulario. Pruebas nuevas:
  `tiempos.test.ts` (la función) y `historial.test.tsx` (editar un vuelo cuyas horas llegan con
  segundos y guardarlo sin volver a escribirlas). Se revisaron los demás formularios que cargan datos
  de la base: los servicios de mantenimiento guardan las horas de uso en minutos, no como hora del
  día, y los reportes ya aceptaban `HH:MM:SS`. No hubo que cambiar nada más.

### H-02 · En iPad y iPhone, Programación e Historial se dejan arrastrar de lado

- **Dónde:** Dirección → Programación (iPad y iPhone) e Historial (iPhone).
- **Gravedad:** baja. No se corta información, pero la página se mueve de lado hacia un espacio en
  blanco: 286 px en iPad y 702 px en iPhone en Programación, y 242 px en iPhone en Historial.
- **Pasos:** abre esas pantallas en el iPad o el iPhone y desliza el dedo hacia la izquierda.
- **Esperado:** la página no se mueve de lado; solo la tabla se desplaza dentro de su recuadro.
- **Obtenido:** toda la página se desplaza de lado.
- **Causa:** los textos ocultos para lectores de pantalla (clase `solo-lector`, con
  `position: absolute`, en `src/index.css`) que van dentro de las tablas escapaban del recuadro con
  desplazamiento. El recuadro (`.contenedor` de
  `src/features/programacion/components/programacion.module.css` y el de `src/shared/ui/Tabla`) tenía
  `overflow-x: auto` pero no estaba posicionado, así que no los recortaba.
- **Prueba:** `pantallas-pequenas.e2e.ts` (proyectos «ipad» e «iphone»). El mensaje de la prueba
  nombra los elementos que se salen. Falló en las corridas 6 y 7; pasa en la 8.
- **Estado: corregido** en el commit `396e418` («Corrige H-02: desplazamiento lateral en pantallas
  pequeñas»). Los dos recuadros llevan ahora `position: relative`. Se revisaron todas las tablas: la
  app solo tiene dos (`Tabla` compartida, que usan todos los módulos, y `TablaProgramacion`), y son
  los únicos recuadros con desplazamiento horizontal, así que quedan todas cubiertas. Prueba
  nueva: `src/shared/ui/desplazamiento.test.ts` revisa el CSS de todo `src` y falla si algún recuadro
  con desplazamiento horizontal no está posicionado (sin la corrección, nombra los dos recuadros).
- **Por confirmar:** revisarlo en el iPhone real (paso 15 de la prueba manual).

### H-03 · Una aeronave sin matrícula «HK + números» no se puede volver a importar

- **Dónde:** Aerocivil → Importar Excel, con un libro de control de vuelos que generó la propia app.
- **Gravedad:** baja. Con matrículas colombianas («HK» y números) no pasa.
- **Pasos:**
  1. Crea una aeronave con una matrícula que no sea «HK» seguida de números (por ejemplo, una
     extranjera o una de prueba como HKE2E1).
  2. Registra un vuelo y descarga el Excel de control de vuelos del mes.
  3. Importa ese mismo Excel.
- **Esperado:** se leen los vuelos de esa aeronave.
- **Obtenido:** la app nombra la hoja «modelo matrícula» y el lector solo reconoce una hoja de
  aeronave si su nombre trae «HK» seguido de números (`/HK-?(\d+)/`, como el prototipo). La hoja se
  ignora y se leen 0 filas.
- **Prueba:** la importación de la prueba usa la aeronave HK0E2E2, que también cumplía la regla
  anterior.
- **Estado: corregido** en el commit `b37099a` («Corrige H-03: importación con cualquier matrícula
  de la flota»). Al importar, la app consulta las matrículas registradas en la flota y reconoce la
  hoja si su nombre trae una de ellas, sin importar guiones ni mayúsculas (`HK-900`, `hk900`). Si el
  nombre no trae ninguna matrícula de la flota, sigue aceptando las colombianas «HK» o «HJ» seguidas
  de números. Pruebas nuevas en `importacionLectura.test.ts`, `importacion.test.ts` e
  `importacionService.test.ts` (una hoja «C208 N123AB» con la aeronave N-123AB en la flota). La de
  `importacionService.test.ts` falla sin la corrección.
- **Pendiente (fuera de este hallazgo):** el generador del Excel de control de vuelos
  (`src/lib/excel/controlVuelos.ts`) todavía reconoce solo «HK» + números en los nombres de las hojas
  de la plantilla. Con las plantillas actuales no afecta.

### H-04 · En iPhone no se pueden llenar el tiempo visual ni el de instrumentos

- **Dónde:** Registrar vuelo y Editar vuelo, en iPhone. Lo mismo pasaba con las horas de aeronave
  (Mantenimiento), que además abrían el teclado de letras.
- **Gravedad:** alta. Desde el teléfono no se podían registrar las condiciones del vuelo.
- **Pasos:** en un iPhone, abre «Registrar vuelo» y escribe `0200` en «Tiempo visual (H:MM)».
- **Esperado:** queda 2:00.
- **Obtenido:** el teclado numérico no tiene «:» y salía «Escribe la duración como H:MM (por ejemplo
  1:30).»
- **Causa:** los campos de duración solo aceptaban el texto con «:». Las horas de 24 h sí funcionaban
  porque insertan los dos puntos solas.
- **Prueba:** la encontró Darío en la prueba manual; la automática escribía las duraciones con «:». Ahora
  `pantallas-pequenas.e2e.ts` teclea en las dos partes, borra, pega y revisa los límites en iPad y iPhone
  emulados.
- **Estado: corregido.** Tres pasos: commit `33ad241` (solo números), `cc80066` (un campo de texto con un
  botón «:» al lado) y, porque a Darío no le gustó el botón, «Campo de tiempo HH:MM con dos puntos fijos»:
  una sola casilla con dos partes, `[HH] : [MM]`, de solo números y con los dos puntos fijos. Los diez campos
  de tiempo usan `CampoTiempo` y las reglas de `src/domain/tiempos.ts` (ADR-0003 y ADR-0005). Se sigue
  guardando en minutos. Cambio frente a `cc80066`: **tecleado** en las horas de una duración, `1250` vuelve a
  ser 1250 horas; **pegado**, `1250` sigue siendo 12:50 (los dos últimos números son los minutos).
- **Por confirmar en el iPhone real:** que salga el teclado de números, que pase solo a los minutos sin
  cerrarlo, que borrar en los minutos vacíos regrese a las horas, que al tocar una parte quede seleccionada y
  que pegar reparta bien (la prueba automática emula el iPhone en Chromium, no en Safari).
