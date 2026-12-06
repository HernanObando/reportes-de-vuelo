# ADR-0014 — Importar los Excel anteriores de la compañía (Fase 8.2)

Estado: aceptada y **revisada por Darío** (6 de diciembre de 2026; ver «Decisiones de Darío tras la revisión»). Sigue [ADR-0005](ADR-0005-patron-pantallas.md),
[ADR-0010](ADR-0010-reportes-aerocivil-excel.md) (mapa de celdas de las plantillas) y
[ADR-0013](ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md). Los archivos **reales** de la compañía llegan
en la Fase 9: aquí se construyó y probó la herramienta con las plantillas de `docs/plantillas` y archivos de ejemplo.

## Qué se hizo

**Dirección → Aerocivil → Importar Excel** (**solo admin**). Carga los tres libros anteriores de la compañía en
tres pasos; **nada se escribe antes del paso 3**:

1. **Subir y detectar.** Se elige un `.xlsx` (máximo 15 MB). Se reconoce el tipo y se listan las hojas con lo que
   se leyó de cada una o el motivo por el que se ignora.
2. **Vista previa.** Contadores (filas leídas, se cargarán, se actualizarán, ya cargadas, en conflicto, con
   problemas, con avisos), aeronaves y aeropuertos que faltan, tripulantes sin coincidencia (con un selector para
   resolver cada uno) y la lista de filas con el motivo de cada problema (filtrable; muestra las primeras 200).
3. **Confirmar y cargar.** Una sola transacción en la base (`importar_libro`). Si algo falla, no queda nada.

Debajo hay un **registro de importaciones** (quién, cuándo, archivo, tipo, cuánto cargó) con **Deshacer** para la
última importación aplicada.

| Libro                                 | Hojas que lee                                                | Dónde se carga                                    |
| ------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------- |
| CONTROL VUELOS                        | Hojas de aeronave (el nombre trae la matrícula, `HK-5429`)   | `vuelos` (marcados con `fuente_importacion`)      |
| HORAS DIARIAS QUINCENALES Y MENSUALES | Una hoja por mes (ENERO … DICIEMBRE y «(2)»)                 | `horas_importadas` (minutos por tripulante y día) |
| PROGRAMACIÓN PILOTOS                  | Una hoja por mes (ENE … DIC y «(2)»); solo la **programada** | `programacion_dias.estado_programado`             |

El tipo se reconoce por la estructura: tabla «Vuelo \| Hoja N°» en la fila 11 (control) o título en la fila 1 con
«HORAS» / «PROGRAMACIÓN» y el primer día del mes en B9 (horas y programación). Las hojas que no son de datos
(DASHBOARD, LISTA, Hoja1, LISTA FESTIVOS) se ignoran con su nota.

## Reglas de cruce y validación (lista pedida en la fase)

1. **Aeronaves**: por matrícula, sin guion y sin importar mayúsculas (`hk-5429` = `HK5429`). Si no existe es un
   **problema** (la fila no se carga); **nunca se crea sola**. La pantalla lista las que faltan y cuántas filas
   afectan; se registran (las crea el admin) y se vuelve a leer el archivo.
2. **Tripulantes**: por nombre, sin «Capt.», «CAP.», «INST.» al inicio, sin tildes ni mayúsculas
   (`INST. héctor Vargas` = `HECTOR VARGAS`). Si no hay coincidencia exacta, el nombre queda en una lista con un
   selector: **«Es [tripulante existente]»** (los de la misma primera y última palabra salen primero con «(parecido)»),
   **«Crear como tripulante nuevo»** u **«Omitir»**. La pantalla arranca con el parecido asociado **solo si hay
   exactamente uno**; se ve y se puede cambiar. Sin decidir u omitido: sus filas no se cargan (un copiloto omitido
   solo avisa y el vuelo se carga sin copiloto). Si en la base hay dos tripulantes con el mismo nombre, no se asocia
   solo: se pide decidir.
3. **Aeropuertos**: el origen y el destino deben ser códigos OACI de 4 letras que existan en Aeropuertos (hay una
   clave foránea). Si no, es un problema; se agrega el aeropuerto en Dirección → Aeropuertos y se vuelve a leer.
   No se inventa ningún código.
4. **Combustible: no aplica a la importación** (decisión de Darío). Los Excel antiguos **no traen columnas de
   combustible**: se agregó después, en la app, como dato adicional. El código conserva por prevención una regla
   (columnas «Combustible»/«Fuel» a la derecha de la R no se cargan y su valor queda en las observaciones), pero
   ningún archivo real la usa; no hay nada pendiente con Duvan por este tema.
5. **Vuelos ya cargados** (no se repiten). Un vuelo del archivo se considera ya cargado si coincide **cualquiera**
   de estas claves con uno de la base o con otra fila del mismo archivo:
   - aeronave + **número de vuelo** (columna A «Vuelo»; se guarda como `AAAA-n`, con el año de la fecha, porque cada
     libro numera desde 1 y la base tiene un índice único `aeronave + numero_vuelo_importado`);
   - aeronave + fecha + **Hoja N°** + encendido + origen + destino (si hay hoja o encendido);
   - aeronave + fecha + origen + destino + tiempo total + piloto.
     Esto también reconoce vuelos registrados en la app y vuelve a importar un libro generado por la propia app.
     Consecuencia conocida: dos vuelos idénticos el mismo día, sin hoja ni encendido, se tomarían por repetidos.
6. **Los vuelos importados no marcan la programación**: el disparador `sincronizar_programacion` solo corre con
   `fuente_importacion is null` (verificado en la base y en la prueba real: 0 filas de programación).
7. **Horas**: una fila por tripulante y día (celdas vacías o en 0 no cuentan). Mismo valor ya cargado → no se repite;
   valor distinto → **se actualiza** y la vista previa muestra «Cambia de 1:00 a 1:30». Más de 24 horas en un día →
   problema. Si el archivo trae dos valores distintos para el mismo día → problema. Si el tripulante ya tiene
   **vuelos reales ese mes**, la fila avisa «No se sumará…»: es la regla de `fh()` que ya aplica el cálculo
   (las horas importadas solo cuentan en meses sin vuelos).
8. **Programación**: solo `estado_programado`; **el cumplido nunca se toca**. Un día sin registro se crea; el mismo
   estado no se repite; un día vacío (solo con estado cumplido) se completa; **un día que en la app ya tiene otro
   estado programado se conserva** (sale «En conflicto») salvo que se marque **«Sobrescribir»** (casilla, por
   defecto apagada). Letras: V, R, L, S, E, B, VA, O como las plantillas; **«V/E» se importa como «vuelo»**
   (decisión P12, igual que `programacion.ts`). Una letra desconocida es un problema por celda (el prototipo la
   convertía en «blanco»). Un libro de **programación cumplida** se reconoce y no se importa.
9. **Datos obligatorios**: fecha válida (2000–2100), tiempo total (o encendido y apagado), piloto, aeronave y
   aeropuertos. Piloto y copiloto no pueden ser la misma persona. El tiempo de vuelo faltante se carga en 0 con aviso.

## Decisiones

1. **Sin dependencia nueva** (decisión de Darío). El lector es propio, sobre JSZip y DOMParser (los que ya usa
   `src/lib/excel`): `lectorExcel.ts` lee cadenas compartidas, texto en línea, booleanos y el **último valor
   calculado de las fórmulas** (las fechas de B9 y las horas son fórmulas). No ejecuta macros ni sigue vínculos.
   Se descartó SheetJS (`xlsx` en npm quedó en 0.18.5 con dos vulnerabilidades conocidas; los arreglos solo están en
   su CDN) y exceljs (21 MB, sin versión desde dic. de 2024; queda solo para las pruebas).
2. **Código en el módulo `reportes`** (Aerocivil) y reglas en `src/domain` (puras, 100 % de cobertura):
   - `importacionLectura.ts`: cuadrículas de celdas → vuelos, horas y días; detección de hojas; normalización de
     nombres; `tipoDeVueloDeObservaciones` (FERRY, SURVEY, TEST/PRUEBA/COMPROBA, ENTREN/TRAINING/PROFICIEN/CHEQUEO/CHECK,
     como el prototipo).
   - `importacion.ts`: la vista previa (cruces, duplicados, decisiones) y la carga para la base.
3. **Roles**: **solo admin** (decisión de Darío; la primera versión lo permitía también al director). El director
   y el piloto no ven la sección «Importar Excel», la URL muestra «No tienes acceso» y la base lo impide:
   `importar_libro`, `deshacer_importacion` y la tabla `importaciones` exigen `es_admin()` (migración
   `20261206160000_importacion_solo_admin.sql`). Las aeronaves las crea solo el admin y la importación nunca las crea.

| Acción                                      | Piloto | Director | Admin |
| ------------------------------------------- | :----: | :------: | :---: |
| Ver Importar Excel                          |   no   |    no    |  sí   |
| Importar un archivo                         |   no   |    no    |  sí   |
| Ver el registro de importaciones            |   no   |    no    |  sí   |
| Deshacer la última importación              |   no   |    no    |  sí   |
| Crear aeronaves (no lo hace la importación) |   no   |    no    |  sí   |

4. **Carga transaccional en la base** (opción elegida entre «función en la base» y «lotes con deshacer»): la función
   `importar_libro(p jsonb)` crea los tripulantes nuevos, los vuelos, las horas o la programación y el registro,
   todo en una transacción. Es `SECURITY INVOKER`: **la RLS de cada tabla sigue mandando**; además pide
   `es_director()` de forma explícita. `anon` no tiene permiso de ejecutarla. La vista previa se calcula en el
   navegador con las mismas reglas, y la base **vuelve a protegerse sola**: `on conflict do nothing` para los vuelos
   (índice único por número de vuelo), y la programación solo cambia si estaba vacía o si se confirmó sobrescribir.
5. **Registro y deshacer**: la tabla `importaciones` guarda quién, cuándo, archivo, tipo, el resumen, los **ids de lo
   que creó** y los **valores que reemplazó**. `deshacer_importacion(id)`:
   - borra los vuelos, las horas y los días de programación que creó (un día que ya tiene estado cumplido solo
     pierde su estado programado), restaura los valores reemplazados y borra los tripulantes que creó;
   - **solo deshace la última importación aplicada** (así nunca se pisa lo de otra posterior); se pueden deshacer
     varias, de la más reciente a la más antigua;
   - si lo importado ya tiene datos que dependen de él (por ejemplo un tripulante creado que ya tiene vuelos
     propios), **no se deshace nada** y se explica;
   - lo que se edite a mano sobre filas importadas se pierde al deshacer (la pantalla lo advierte).
6. **Tripulantes creados**: son tripulantes normales (la tabla no tiene marca de «prueba»), con el nombre del archivo
   sin «Capt.» y cargo `piloto` (o `copiloto` si solo aparece como copiloto). Se completan o corrigen en Tripulación;
   deshacer la importación los borra si no tienen otros datos. En la Fase 9 se borran con el resto de datos de prueba.
7. **Un libro por vez**: si un archivo mezcla tipos de libro, se rechaza. Las hojas «Resumen Vuelos» y cualquier hoja
   con la tabla pero sin matrícula en el nombre se ignoran (repiten los vuelos de las hojas de aeronave: sin esto cada
   vuelo se leería dos veces; lo encontró la prueba con el archivo generado por la propia app).
8. **Límites del lector**: 15 MB por archivo, 20.000 filas y 100 columnas por hoja. No hay tope de tamaño
   descomprimido (JSZip no lo expone): lo sube un usuario autorizado y se lee en su navegador.
9. **Tipos de la base**: `database.types.ts` se regeneró con `supabase gen types --remote` (solo se agregó la tabla
   `importaciones` y las dos funciones).

## Diferencias intencionales con el prototipo

- Horas: se leen las filas de pilotos **con nombre** de la 10 a la 15, para servir a la plantilla actual (5 filas,
  10 a 14) y al formato anterior (6, 10 a 15), como el prototipo. De la 16 en adelante es el resumen semanal. Se
  confirma con los archivos reales en la Fase 9. En PROGRAMACIÓN se siguen leyendo las 5 filas de la plantilla.
- Programación: letras desconocidas no se vuelven «blanco» (se avisan); la cumplida no se importa.
- Vuelos: se reconoce el repetido por tres claves (el prototipo, por `cv_<matrícula>_<n>`), y se validan aeronave,
  tripulantes y aeropuertos contra la base en la vista previa.
- Sin «auto-creación» de nada: aeronaves y aeropuertos nunca se crean; tripulantes solo si el usuario lo pide.

## Verificación contra la base real (6 de diciembre de 2026)

Migración `20261206150000_importacion_de_excel.sql`, **aprobada por Darío** y aplicada con `supabase db push`
(antes, `--dry-run`: solo esa migración). Prueba con las cuentas de prueba (director, admin y piloto) en un bloque
que **termina siempre en excepción** (todo se revierte; verificado después con una consulta de solo lectura: 0
importaciones, 0 tripulantes de prueba, 0 filas de 2030, disparador `fijar_metadatos` activo). **28 de 28
comprobaciones correctas**:

| Comprobación                                                                                             | Resultado |
| -------------------------------------------------------------------------------------------------------- | --------- |
| Director importa 2 vuelos y crea al tripulante nuevo; el vuelo lo usa; el registro cuenta 2/1            | correcto  |
| Los vuelos importados no marcan la programación                                                          | correcto  |
| Repetir un vuelo no lo duplica; el registro cuenta 0 creados                                             | correcto  |
| Error a la mitad (aeropuerto inexistente): se revierte todo, también el tripulante nuevo                 | correcto  |
| Horas: 3 días sin duplicar; una segunda importación crea 1 y reemplaza 1                                 | correcto  |
| Programación: sin confirmar se conserva lo que había; confirmando se sobrescribe; el cumplido no se toca | correcto  |
| Deshacer una que no es la última: rechazado con su mensaje                                               | correcto  |
| Deshacer en orden inverso: restaura estados y horas anteriores, borra lo creado                          | correcto  |
| Deshacer con datos que dependen (vuelo propio del tripulante creado): no se deshace nada                 | correcto  |
| Sin dependencias: se deshace y borra vuelos y tripulante; no se deshace dos veces                        | correcto  |
| Admin importa, ve el registro y deshace                                                                  | correcto  |
| Piloto: no importa, no deshace, no ve el registro y no puede escribir en él                              | correcto  |

Nota de la prueba: dentro de una sola transacción todas las importaciones comparten `now()`, así que el bloque
desactiva el disparador `fijar_metadatos` de `importaciones` (solo dentro de la transacción, que se revierte) para
simular horas distintas. En producción cada importación es su propia transacción. Se corrió tres veces: la primera
paró por ese detalle, la segunda se cortó por el largo del mensaje y la tercera, con salida compacta, dio el resultado.

## Pruebas automáticas

- **Dominio** (`importacionLectura.test.ts`, `importacion.test.ts`; 100 % de líneas y ramas): lectura de cada tipo de
  hoja, fechas y horas, detección, nombres, cruces de aeronave/tripulante/aeropuerto, duplicados (base y archivo),
  combustible sin tipo, horas con cambios y avisos, programación con conflictos, decisiones y carga para la base.
- **Lector** (`lectorExcel.test.ts`): ida y vuelta con los **generadores y las plantillas reales** (los tres libros) y
  casos de XML (cadenas compartidas, texto en línea, errores, fechas, celdas fuera de límite, archivo roto).
- **Ejemplos** (`importacionDeEjemplo.test.ts`): los archivos con problemas a propósito, contra una base de pruebas.
- **Servicio** (`importacionService.test.ts`): lectura del archivo, catálogos por fechas, carga (errores con su
  mensaje), deshacer y registro.
- **Pantalla** (`importar.test.tsx`): los tres pasos, resolución de tripulantes, carga y error de carga (no se cargó
  nada), conflictos de programación, filtros, registro y deshacer con su error. Acceso por rol en `acceso.test.tsx`.

## Prueba manual (guía para Darío)

Los archivos están en `salida-pruebas/` (no se suben a git); si no están, `SALIDA_PRUEBAS=1 npx vitest run
src/lib/excel/importacionDeEjemplo.test.ts` los vuelve a generar.

1. Entra como **admin** → **Dirección → Aerocivil → Importar Excel**.
2. Sube `IMPORTAR_ejemplo_CONTROL_con_problemas.xlsx`. Debes ver **9 filas leídas, 3 se cargarán, 2 ya cargadas y
   4 con problemas** (la hoja «Resumen Vuelos» aparece ignorada). En «Filas con problemas»: la aeronave **HK1234** no
   está registrada, el aeropuerto **SKZZ** no existe, piloto y copiloto son la misma persona y **ZOE REY** no está
   en la base. En «Filas ya cargadas»: una repetida en el archivo y una que ya existe en la base (4 de noviembre).
3. En «Tripulantes que no se encontraron», elige para **Capt. ZOE REY** «Crear como tripulante nuevo»: las filas con
   problemas bajan a 3 y las que se cargan suben a 4. **Todavía no se guardó nada.**
4. Pulsa **Confirmar y cargar 4 filas** → confirma. Mira Dirección → Aerocivil → Bases de datos: 4 vuelos nuevos
   (Fuente «excel: …») y ZOE REY en tripulantes. En el calendario de programación esos días **no** quedan marcados.
5. Sube de nuevo el mismo archivo: ahora las 4 filas salen «Ya cargada» y no hay nada que cargar.
6. Sube `IMPORTAR_ejemplo_HORAS.xlsx` (mes de octubre de 2026): resuelve ZOE REY («Es ZOE REY») y carga. Súbelo otra
   vez: todo sale «Ya cargada».
7. Sube `IMPORTAR_ejemplo_PROGRAMACION.xlsx`: carga los estados. Cambia a mano un día en la programación de la app,
   vuelve a subir el archivo: ese día sale **«En conflicto»** y se conserva; marca «Sobrescribir» y pasa a «Se actualizará».
8. En «Importaciones anteriores» aparece la lista. **Deshacer** solo está en la última; al deshacer, lo que cargó
   desaparece y vuelve lo anterior. Deshaz en orden hasta dejar la base como estaba.
9. Como piloto, la sección «Importar Excel» no aparece y la ruta te manda a «No tienes acceso».

Los datos de prueba (HK900, HK901, PRUEBA Piloto/Copiloto, SKAR…) no se tocan; lo importado en esta prueba se puede
dejar o deshacer.

## Observaciones

- Con los libros reales de la Fase 9 pueden aparecer diferencias que los ejemplos no tienen: nombres de hojas,
  más de 5 pilotos en una hoja de mes, números de vuelo que reinician, columnas de combustible, textos en celdas de
  fecha. La vista previa está pensada para que se vean antes de cargar.
- `auditoria` guarda cada fila creada por la importación (como cualquier otro cambio) y el registro de importaciones
  (con la lista de ids creados): una importación grande genera una fila de auditoría de varios cientos de KB.

## Pendiente

- **Tope de tamaño descomprimido** del libro (hoy solo 15 MB comprimido).
- Pantalla pequeña: la vista previa usa tablas con desplazamiento horizontal; no hay una versión «tarjetas».
- Confirmar con los archivos reales (Fase 9) las filas de pilotos de HORAS (5 o 6) y que PROGRAMACIÓN no traiga más de 5.

## Decisiones de Darío tras la revisión (6 de diciembre de 2026)

1. **Combustible**: los Excel antiguos no traen columnas de combustible (se agregó después en la app). La regla de
   combustible sin tipo **no aplica** a la importación; queda documentada como no aplicable.
2. **Importar Excel: solo admin** (no director). Aplicado en la pantalla, la ruta, la base y las pruebas.
3. **Deshacer solo la última importación**: aprobado.
4. **HORAS**: se leen las filas de pilotos con nombre, sean 5 (10–14) o 6 (10–15); se confirma con los archivos
   reales en la Fase 9.
5. **Tripulantes creados al importar**: normales, sin marca de prueba; se borran con los datos de prueba en la Fase 9.
6. **Cobertura**: `npm run test:cobertura` corre con `--testTimeout=60000` (dos pruebas de `src/lib/excel` pasaban de
   los 5 s con la cobertura activa, ya antes de esta fase). `npm run test` no cambia.
