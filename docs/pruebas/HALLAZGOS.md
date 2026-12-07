# Hallazgos de la prueba completa

Errores de la aplicación encontrados por la prueba automática (`npm run e2e`) o por la prueba manual
(`PRUEBA-MANUAL-COMPLETA.md`). Aquí **no se corrigen**: se anotan con los pasos para reproducirlos y
se corrigen en una tarea aparte.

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

En la corrida 7 la prueba ya busca las hojas «MAR» y «MAR (2)» de los libros de programación, y por
fin corrió la prueba de los 3 PDF mensuales (control, horas y cumplida), que pasó.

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
- **Causa probable (sin corregir):** la base devuelve las horas con segundos (`HH:MM:SS`) y
  `src/features/vuelos/services/vuelosService.ts` (línea 232) las pasa tal cual al formulario
  (`src/features/vuelos/components/esquemaVuelo.ts`, línea 212), que solo acepta `HH:MM`.
- **Prueba:** `08-historial.e2e.ts` › «editar un vuelo» (corridas 3 a 6, con captura en el informe).

### H-02 · En iPad y iPhone, Programación e Historial se dejan arrastrar de lado

- **Dónde:** Dirección → Programación (iPad y iPhone) e Historial (iPhone).
- **Gravedad:** baja. No se corta información, pero la página se mueve de lado hacia un espacio en
  blanco: 286 px en iPad y 702 px en iPhone en Programación, y 242 px en iPhone en Historial.
- **Pasos:** abre esas pantallas en el iPad o el iPhone y desliza el dedo hacia la izquierda.
- **Esperado:** la página no se mueve de lado; solo la tabla se desplaza dentro de su recuadro.
- **Obtenido:** toda la página se desplaza de lado.
- **Causa probable (sin corregir):** los textos ocultos para lectores de pantalla (clase
  `solo-lector`, con `position: absolute`, en `src/index.css`) que van dentro de las tablas escapan
  del recuadro con desplazamiento. El recuadro (`.contenedor` de
  `src/features/programacion/components/programacion.module.css` y el de `src/shared/ui/Tabla`) tiene
  `overflow-x: auto` pero no está posicionado, así que no los recorta.
- **Prueba:** `pantallas-pequenas.e2e.ts` (proyectos «ipad» e «iphone»). El mensaje de la prueba
  nombra los elementos que se salen.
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
- **Decisión para Darío:** ¿la flota tendrá alguna vez matrículas que no sean «HK» + números? Si no,
  basta con dejarlo anotado.
- **Prueba:** la importación de la prueba usa la aeronave HK0E2E2 para cumplir esa regla.
