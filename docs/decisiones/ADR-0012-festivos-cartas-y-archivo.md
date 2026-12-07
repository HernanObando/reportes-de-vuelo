# ADR-0012 — Festivos, cartas y archivo de reportes (Fase 7.3)

Estado: aceptada y **aprobada por Darío** tras su prueba manual (5 de diciembre de 2026; ver «Revisión de Darío»).
Sigue [ADR-0010](ADR-0010-reportes-aerocivil-excel.md) y
[ADR-0011](ADR-0011-reportes-aerocivil-pdf.md). Las plantillas actuales son **de prueba**: los formatos
definitivos llegan en la Fase 9.

## Qué se hizo

1. **Mapa de plantillas** (`src/domain/plantillas.ts`): es el único lugar con hojas, celdas, filas y columnas
   de las plantillas de Excel (CONTROL, HORAS y PROGRAMACIÓN). Los escritores de `src/lib/excel/` y
   `src/domain/reportesAerocivil.ts` lo leen. Para cambiar una plantilla en la Fase 9: se reemplaza el archivo de
   `src/assets/plantillas/`, se ajusta el mapa y se corren las pruebas.
2. **Domingos y festivos de Colombia en rojo** en HORAS y PROGRAMACIÓN (Excel y PDF) y en la pantalla
   Programación.
3. **Carta de certificación de horas** en **Dirección → Certificaciones** (director y admin).
4. **Carta de estadística del mes** en **Dirección → Aerocivil**.
5. **Archivo:** cada PDF que se descarga queda guardado en el bucket `reportes`, con su fila en la base, y se
   puede ver y descargar por mes.

## Decisiones

1. **El mapa no cambia la salida.** Pasar las celdas al mapa no cambió ningún libro. La prueba
   `src/lib/excel/huellas.test.ts` compara la huella (SHA-256) de cada parte del `.xlsx` con la de antes de la
   7.3:
   - CONTROL queda idéntico;
   - en HORAS y PROGRAMACIÓN solo cambian las 14 hojas que tocan los festivos: las 12 de mes, la copia de
     diciembre (el libro de la prueba tiene 7 pilotos) y la lista de festivos.
2. **Festivos** (`src/domain/festivos.ts`, función pura, 100 % de cobertura). Los festivos salen de las leyes;
   no hay fechas escritas a mano.
   - **Ley 51 de 1983, art. 1.**
     - Se trasladan al lunes siguiente cuando no caen en lunes: 6 de enero, 19 de marzo, 29 de junio, 15 de
       agosto, 12 de octubre, 1 y 11 de noviembre, Ascensión, Corpus Christi y Sagrado Corazón.
     - No se trasladan: 1 de enero, 1 de mayo, 20 de julio, 7 de agosto, 8 y 25 de diciembre, Jueves y Viernes
       Santo.
   - **Ley 2578 de 2026, art. 6.**
     - Nuestra Señora del Rosario de Chiquinquirá, 9 de julio, con el traslado de la Ley 51.
     - **Decisión de Darío:** se cuenta desde 2026. Desde ese año son 19 festivos.
   - **Pascua:** algoritmo de Meeus/Jones/Butcher (calendario gregoriano).
     - Jueves Santo = Pascua − 3; Viernes Santo = Pascua − 2.
     - Ascensión = Pascua + 39, Corpus = Pascua + 60, Sagrado Corazón = Pascua + 68; estos tres pasan al lunes.
   - Las pruebas comparan 2026 completo con la lista oficial (anexo «Ley Emiliani» de 2026 del Banco Agrario
     de Colombia, más Chiquinquirá el 13 de julio, como lo aplican el Ministerio de Hacienda y la Alcaldía de
     Armenia). También comprueban que 2025 tiene 18 festivos sin Chiquinquirá, y que en 2027, 2028, 2030 y
     2031 los trasladables caen en lunes.
3. **Los rojos con las reglas de la plantilla (decisión de Darío).** Las plantillas ya colorean con formato
   condicional: una regla «dom» y una regla `COINCIDIR(día; lista de festivos; 0)`. Se usan así:
   - las celdas de días con letra roja **escrita a mano** (festivos de 2021–2022 de la plantilla) pasan a su
     estilo gemelo con letra negra; letra, borde y relleno no cambian;
   - la lista de festivos de la plantilla («LISTA » en HORAS, «LISTA FESTIVOS » en PROGRAMACIÓN) se llena con
     los festivos **del año del reporte**;
   - la regla de cada hoja de mes se amplía de `B2:B18` a `B2:B20` para que quepan los 19;
   - en PROGRAMACIÓN se llena además la tabla «FESTIVOS» del mes (día y nombre, filas 18 a 21). Nunca hay más
     de 4 festivos en un mes. Dos festivos pueden caer el mismo día (en 2025, Sagrado Corazón y San Pedro, 30 de
     junio): salen los dos.
   - Así el rojo sale en Excel y en el PDF (que evalúa las mismas reglas, ADR-0011 decisión 10).
4. **Pantalla Programación:** el encabezado del día sale en rojo los domingos y festivos. Los lectores de
   pantalla oyen «festivo: Navidad» o «domingo».
5. **Cartas** (`src/domain/cartas.ts` con el texto; `src/lib/pdf/carta.ts` con el dibujo).
   - **Estructura, letra y tamaños** de la carta de Word de la compañía
     (`docs/plantillas/Cartas - cominucados.docx`). Las posiciones se midieron en el PDF que Word exporta:
     - A4, márgenes de 2 cm;
     - fecha a la derecha;
     - «Señor(es):», destinatario y ciudad;
     - cuadro ASUNTO;
     - saludo, cuerpo justificado, despedida y firma;
     - pie con nombre, dirección y web.
   - **Letras (decisión de Darío):**
     - **Carlito** (métricas de Calibri) en el cuerpo, la fecha y el pie;
     - **Liberation Sans** 2.1.5 (métricas de Arial) en «Cordialmente,» y la firma;
     - las dos tienen licencia SIL OFL 1.1. Liberation Sans sale del paquete oficial
       `liberation-fonts-ttf-2.1.5.tar.gz` del proyecto liberationfonts (publicado el 30 de septiembre de 2021),
       y su licencia está en `src/assets/fuentes/LiberationSans-LICENSE.txt`;
     - Word usa Avenir (no es libre) en la fecha y el pie: aquí van en Carlito (**aprobado por Darío**; se revisa
       con los formatos definitivos en la Fase 9).
   - **Tablas** (la carta de Word no trae): como el prototipo, con encabezado gris azulado, bordes finos y filas
     de 16 pt.
     - Si el cuerpo no cabe, sigue en otra página con el mismo pie y repite el encabezado de la tabla.
     - La despedida y la firma pasan juntas a la página siguiente.
   - **Peso:** ~1 MB por carta, porque las letras van completas (ADR-0011 decisión 3).
6. **Certificación de horas** (decisión de Darío: «el prompt»).
   - **Asunto:** «CERTIFICACIÓN DE HORAS DE VUELO - CAPT. [NOMBRE] - PERIODO DEL [fecha] AL [fecha]». «CAPT.»
     va para pilotos y copilotos, como en los Excel (decisión de Darío, revisión).
   - **Destinatario:** «A quien corresponda» por defecto; se puede editar.
   - **Párrafo:** «el Capt. [NOMBRE]», documento de identidad y licencias del tablero de tripulación.
   - **Un solo cuadro de horas voladas por aeronave** (diseño final de Darío; ver «Cambios después de la
     aprobación»). La carta no menciona la posición.
   - **Sin** cantidad de vuelos ni línea de «N vuelo(s)».
   - Se elige el piloto o copiloto (activos e inactivos) y el periodo desde/hasta; por defecto, el mes anterior.
   - Las horas se calculan en `src/domain` (`horasPorAeronave` y `totalDeHoras`).
7. **Carta de estadística del mes.**
   - **Asunto:** «INFORME ESTADÍSTICO MENSUAL DE OPERACIONES DE VUELO - [MES AÑO]».
   - **Destinatario:** el de Configuración (`destinatario_estadistica`); si está vacío, «Unidad Administrativa
     Especial de Aeronáutica Civil». Se puede editar antes de descargar.
   - **Indicadores:** vuelos, tiempo total, tiempo de vuelo, visual e instrumentos.
   - **Tablas:** por aeronave, por tipo de vuelo y por tripulante, cada una con vuelos, tiempo total y tiempo de
     vuelo.
   - Las cuentas están en `src/domain` (`estadisticaDelMes`).
   - El tipo «Otro» sale agrupado como «Otro»; el texto libre de `tipo_vuelo_otro` no se usa (**aprobado por
     Darío**). Un vuelo sin tipo sale como «Sin tipo».
8. **Archivo** (`archivoService.ts`). Usa tablas y bucket que ya existían en el esquema inicial: no hubo
   migración.
   - **PDF del mes** (control, horas, programación cumplida y carta de estadística):
     - el archivo va a `reportes/mensuales/AAAA-MM/<nombre>.pdf`;
     - se crea o actualiza la fila de `reportes_mensuales` del mes, con la **foto de la estadística**
       (`estadisticas`, `estadisticas_generadas_en`);
     - se crea o actualiza una fila por tipo en `reportes_mensuales_archivos` (restricción única `reporte_id` +
       `tipo`).
   - **Regenerar reemplaza (aprobado por Darío).**
     - Un mes tiene un solo PDF de cada tipo: el último. La foto de la estadística se actualiza.
     - Si el nombre cambia, el archivo viejo se borra del bucket.
     - Motivo: el esquema ya define un archivo por tipo y mes, y para la Aerocivil vale el último reporte. Llevar
       versiones exigiría cambiar el esquema y la pantalla.
   - **Certificaciones:** cada una es un documento **nuevo** en `documentos`.
     - Categoría «Certificación de horas»; el archivo va a `reportes/documentos/<id>/<nombre>.pdf`.
     - No reemplaza a otra, porque cada certificación se expide en su fecha y puede ser de otro periodo o de
       otro destinatario.
   - **Si el PDF se descarga pero no se puede archivar**, la descarga no se pierde: la pantalla dice «El PDF se
     descargó, pero no se pudo guardar en el archivo: …».
   - **Listas por mes** con «Ver» (pestaña nueva) y «Descargar». Las URL de Storage duran 60 s. Solo el director
     y el admin ven y archivan (RLS de las tablas y del bucket).

## Festivos de 2027 (comprobación)

| Fecha           | Festivo                    |
| --------------- | -------------------------- |
| 1 de enero      | Año Nuevo                  |
| 11 de enero     | Reyes Magos                |
| 22 de marzo     | San José                   |
| 25 de marzo     | Jueves Santo               |
| 26 de marzo     | Viernes Santo              |
| 1 de mayo       | Día del Trabajo            |
| 10 de mayo      | Ascensión del Señor        |
| 31 de mayo      | Corpus Christi             |
| 7 de junio      | Sagrado Corazón            |
| 5 de julio      | San Pedro y San Pablo      |
| 12 de julio     | Virgen de Chiquinquirá     |
| 20 de julio     | Independencia              |
| 7 de agosto     | Batalla de Boyacá          |
| 16 de agosto    | Asunción de la Virgen      |
| 18 de octubre   | Día de la Raza             |
| 1 de noviembre  | Todos los Santos           |
| 15 de noviembre | Independencia de Cartagena |
| 8 de diciembre  | Inmaculada Concepción      |
| 25 de diciembre | Navidad                    |

## Prueba manual (guía para Darío)

Entra con un usuario **director** o **admin**.

1. **Festivos en la pantalla:** abre **Programación** en diciembre de 2026. Los encabezados de los días 6, 8, 13,
   20, 25 y 27 deben salir en rojo; los demás, en negro.
2. **Festivos en Excel y PDF:** en **Dirección → Aerocivil**, mes diciembre de 2026, descarga «Horas de pilotos» y
   «Programación cumplida», en Excel y en PDF.
   - Los días en rojo deben ser solo los domingos y el 8 y el 25.
   - En PROGRAMACIÓN, la tabla «FESTIVOS» debe decir «8 Día de la Inmaculada Concepción» y «25 Navidad».
3. **Archivo:** cada PDF debe mostrar «Se descargó … y quedó en el archivo.». En la tarjeta «Archivo de
   reportes» deben aparecer bajo «Diciembre de 2026».
   - Toca «Ver»: se abre en una pestaña nueva.
   - Toca «Descargar»: se descarga.
   - Vuelve a descargar el mismo PDF: en la lista sigue habiendo **uno solo** (reemplaza).
4. **Carta de estadística:** en la misma pantalla, la tarjeta «Carta de estadística · diciembre de 2026».
   - El destinatario debe ser el de Configuración.
   - Descarga la carta y revisa asunto, indicadores y tablas. Queda en el archivo como «Carta de estadística».
5. **Certificación:** entra a **Dirección → Certificaciones**.
   - Elige «PRUEBA Piloto · Piloto», desde 1/12/2026 hasta 31/12/2026, y genera.
   - El PDF debe decir «el Capt. PRUEBA PILOTO» y traer un cuadro con HK900 · B200 en 11:00 y Total 11:00.
   - La certificación aparece en «Certificaciones archivadas». Si la generas otra vez, aparece una segunda (no
     reemplaza).
6. **Errores:**
   - sin elegir tripulante debe decir «Elige el piloto o copiloto.»;
   - con «Desde» después de «Hasta» debe decir «La fecha final no puede ser anterior a la inicial.».
7. **Permisos:** con un usuario **piloto**, Dirección → Certificaciones no debe abrir.

Las muestras generadas con los datos de prueba de la base están en `salida-pruebas/` (no se suben al
repositorio):

- `CERTIFICACION_HORAS_PRUEBA_PILOTO_2026-12-01_2026-12-31.pdf`;
- `ESTADISTICA_MENSUAL_2026-12.pdf`;
- los libros y PDF de HORAS y PROGRAMACIÓN con los festivos corregidos.

Para regenerarlas:

1. Se vuelcan los datos con una consulta de **solo lectura** (como en ADR-0010, y además las columnas de la carta
   de `compania`, `tripulantes` con documento, `tripulante_licencias` y los tiempos visual, instrumentos y tipo
   de los vuelos) a `salida-pruebas/datos-reales-7-3.json`.
2. Se corre:

```powershell
$env:SALIDA_PRUEBAS='1'; npx.cmd vitest run src/features/aerocivil/services/salidaPruebas.test.ts
```

## Revisión de Darío (5 de diciembre de 2026)

- Prueba manual bien: programación con domingos y festivos en rojo, PDF archivados con «Ver» y «Descargar», carta
  de estadística y certificación correctas. Lista de festivos de 2027 verificada (Chiquinquirá por la Ley 2578 de
  2026, trasladada al lunes 12 de julio). **Fase 7.3 aprobada.**
- Decisiones:
  1. En el asunto de la certificación, «CAPT.» para todos, pilotos y copilotos (como en los Excel). (Después, el
     párrafo también pasó a «el Capt.»: ver «Cambios después de la aprobación».)
  2. Regenerar un PDF del mes reemplaza al anterior; las certificaciones son siempre un documento nuevo.
  3. «Otro» agrupado sin el texto libre en la estadística.
  4. Carlito en lugar de Avenir; se revisa con los formatos definitivos en la Fase 9.

## Cambios después de la aprobación

### 1. Horas por aeronave (commit «Certificación: horas por aeronave»)

Darío pidió un segundo cuadro «Horas por aeronave» (como piloto, como copiloto y total) debajo del cuadro de
horas. Para que cupieran 3 aeronaves en una página se agregó una firma compacta, que se usaba solo si hacía
falta. Este diseño quedó reemplazado por el siguiente.

### 2. Solo horas por aeronave (diseño final, commit «Certificación: solo horas por aeronave»)

- **Un solo cuadro:**
  - columnas: Aeronave («matrícula · modelo»; solo la matrícula si no tiene modelo) y Horas voladas (H:MM);
  - las horas son el tiempo total (encendido a apagado) de todos los vuelos del periodo, como piloto o como
    copiloto, sin distinguir;
  - fila «Total» en negrita;
  - solo aeronaves con horas en el periodo, ordenadas por matrícula;
  - se quitaron el cuadro de horas como piloto, como copiloto y total, y la frase «Las horas registradas se
    discriminan por aeronave así:».
- **Párrafo:** «… certifica que el Capt. [NOMBRE], identificado(a) con documento de identidad No. …, titular de
  la licencia …, registró las siguientes horas de vuelo por aeronave entre el [fecha] y el [fecha], de acuerdo
  con los reportes de vuelo de la compañía:» y después el cuadro.
- **Sin posición:** «Capt.» para todos en el párrafo y «CAPT.» en el asunto. La carta no dice piloto, copiloto
  ni capitán.
- **Sin horas en el periodo:** no hay cuadro. El párrafo dice «… no registró horas de vuelo entre el [fecha] y
  el [fecha], de acuerdo con los reportes de vuelo de la compañía.».
- **Cálculos** en `src/domain/cartas.ts`:
  - `horasPorAeronave` suma por aeronave;
  - `totalDeHoras` da la fila Total; una prueba comprueba que es el tiempo total de todos sus vuelos del
    periodo, para varios tripulantes y periodos;
  - `tablaDeCertificacion` arma el cuadro.
  - El servicio lee la aeronave de cada vuelo, y la matrícula y el modelo de `aeronaves` (activas e inactivas).
    Una aeronave que no aparezca se muestra con su id: no se inventa la matrícula.
- **Espacio: sin firma compacta.** Con un solo cuadro, la carta cabe en una página con las medidas de Word.
  Medido con las letras reales:
  - sin licencias y con destinatario de un renglón: hasta 7 aeronaves en una página;
  - caso pesado (dos licencias, destinatario de 4 renglones, nombre largo): hasta 4 aeronaves.
  - La firma compacta ya no hacía falta para 3 aeronaves, así que se quitó y la carta vuelve a las medidas de
    Word.
  - Si no cabe (aprobado por Darío: desde 4 aeronaves puede pasar), el cierre y la firma pasan juntos a la
    página 2, como en la carta de estadística.

## Observaciones

- **Renglones distintos de Word:** Word redondea el ancho de las letras un poco hacia abajo. Por eso un renglón
  del cierre puede partirse en otro sitio (482,1 pt contra 481,9 pt disponibles). El texto es el mismo.
- **Datos de prueba:** PRUEBA Piloto no tiene licencias cargadas, así que el párrafo no las menciona. Los vuelos
  de prueba no tienen tiempo visual ni de instrumentos, así que esos indicadores salen en 0:00.
- **Rojo escrito en la plantilla:** en HORAS sigue en rojo el valor «11:00» del 4 de diciembre. Viene de otra
  regla de la plantilla (ya salía así en la 7.2), no de los festivos.
- **Tabla «FESTIVOS» de PROGRAMACIÓN:** la celda del día usa el estilo de B18, porque B20 y B21 de la plantilla
  no tienen borde.
- **Dónde vive Certificaciones:** está en el módulo `aerocivil`. El módulo `reportes` queda para la Fase 8.

## Pendiente

- Formatos definitivos de las plantillas y de la carta: Fase 9.
- **Certificación pedida por el tripulante: generar el PDF en el servidor** (para la Fase 9 / Duvan; ver abajo).

## Certificación pedida por el tripulante («Mis Datos», 7 de diciembre de 2026)

Pedido por Darío para cuando el Director de Operaciones no esté disponible.

- El piloto o copiloto genera **solo la suya** en «Mis Datos» (antes «Mi ficha»; `/mi-ficha` redirige a
  `/mis-datos`). Es la misma función y la misma carta de la Dirección, con la línea «Generado a solicitud
  del tripulante.» en letra pequeña al pie.
- Se archiva como documento nuevo en `documentos/solicitadas/<tripulante>/<documento>/<archivo>`, con
  `documentos.tripulante_solicitante_id`. Quién y cuándo quedan en `created_by` y `created_at` (los fija la
  base). La Dirección la ve con «Generada por el tripulante».
- Permisos (migración `20261207204626`, aprobada por Darío): el piloto solo **crea y lee** las que él pidió;
  no las modifica ni las borra, y no ve las de otros, las que expidió la Dirección sobre él ni los reportes
  mensuales. Probado en la base real con un bloque que termina siempre en excepción: 21 de 21
  comprobaciones correctas y sin residuos.
- La columna no tiene llave foránea a `tripulantes`: es un registro histórico y no debe cambiar ni impedir
  borrar una ficha.

### Limitación conocida

El PDF se genera en el **navegador**, así que la base no puede comprobar su contenido: una persona con
conocimientos técnicos podría subir otro PDF a su propia carpeta (quedaría marcado como pedido por ella, con
fecha y hora). Mejora futura: **generar el PDF en el servidor**. Queda pendiente para la Fase 9 / Duvan.
