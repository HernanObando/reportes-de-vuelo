# ADR-0010 — Reportes Aerocivil en Excel (Fase 7.1)

Estado: aceptada y **aprobada por Darío** tras su revisión de los libros en Excel (5 de diciembre de 2026). Sigue el patrón de
[ADR-0005](ADR-0005-patron-pantallas.md). Las cuentas viven en `src/domain/reportesAerocivil.ts` (100 % de
cobertura) y usan las reglas de horas, límites y programación ya existentes (ADR-0003, ADR-0004, ADR-0009). La
escritura del Excel vive en `src/lib/excel/`. Referencia del prototipo: `genXLSX` y las funciones de las tres
plantillas.

## Qué se hizo

- **Dirección → Aerocivil → Reportes** (`/direccion/aerocivil/reportes`, director y admin; `/direccion/aerocivil`
  lleva ahí). Selector de mes (por defecto, el mes actual) y cuatro botones:
  - **Control de vuelos**: una hoja por aeronave con los vuelos de enero al mes elegido;
  - **Horas de pilotos**: minutos por día, total del mes, semanas y nivel de fatiga;
  - **Programación cumplida** (título «PROGRAMACION CUMPLIDA PILOTOS») y **Programación programada**: el libro
    del año, una hoja por mes.
- **Vista previa** del mes con las mismas funciones que llenan el Excel: vuelos del mes, horas por piloto con el
  nivel de fatiga y la programación cumplida. Si no hay datos, lo dice («No hay vuelos registrados en junio de
  2026.»). Al descargar, aviso «Se descargó …» y los avisos de la generación (por ejemplo, hojas agregadas).
- **Encabezado** en los tres libros con el código, la revisión y la fecha de Configuración (`compania`).
- **Más de 5 pilotos**: hojas extra idénticas a la del mes, justo después de ella («DICIEMBRE (2)» en HORAS,
  «DIC (2)» en PROGRAMACIÓN).

## Decisiones

1. **Librerías (decisión de Darío):** `jszip` 3.10.2 (dependencia) abre el `.xlsx` y el XML se edita con el
   `DOMParser` del navegador. `exceljs` 4.4.0 queda **solo en desarrollo**: es la segunda librería, de solo
   lectura, con la que las pruebas abren cada archivo generado. Ninguna se carga hasta descargar: el servicio
   usa `import('@/lib/excel')` y el build deja el Excel en un archivo aparte (~113 kB).
2. **Plantillas** copiadas sin cambios (mismo sha256) de `docs/plantillas/` a `src/assets/plantillas/`
   (`control-vuelos.xlsx`, `horas-pilotos.xlsx`, `programacion-pilotos.xlsx`). Vite las publica con nombre
   con huella y la app las descarga con `fetch`.
3. **Solo valores en las celdas.** Se escriben números, textos (en línea) y el valor guardado de las fórmulas
   (la fórmula se conserva). No se cambian anchos, combinaciones, formatos condicionales ni los estilos de la
   plantilla: cuando hace falta otro formato se agrega una copia del estilo de la celda al final (formato de
   número, relleno, color de letra o «Reducir hasta ajustar»). Solo se reescriben las partes del archivo que
   cambian (por ejemplo, `styles.xml` de PROGRAMACIÓN queda idéntico). Excel recalcula al abrir.
4. **CONTROL (decisión de Darío, como el prototipo):** cada hoja lleva los vuelos **de enero al mes elegido**,
   ordenados por fecha y hora de encendido; «Resumen Vuelos» lleva todos los vuelos. «Equipo» es el modelo de
   la aeronave. La celda I2 llevaba `TODAY()`: se reemplaza por la **fecha de generación** (aprobado por
   Darío). También se llena la fecha del DASHBOARD («Última actualización: DD/MM/AAAA HH:MM», hora de Bogotá).
5. **Aeronaves sin hoja en la plantilla (decisión de Darío, revisión):** la plantilla trae una hoja por aeronave
   de la flota real (HK-5429, HK-5124, HK-5195). Llevan hoja las aeronaves **activas** de la flota y las que
   tienen **vuelos** en el periodo (aunque estén inactivas); una activa sin vuelos lleva su hoja vacía (aprobado
   por Darío). Si una no tiene hoja, se agrega copiando la
   primera hoja de aeronave de la plantilla, con su formato, encabezado y tabla, sin los datos de ejemplo:
   - nombre «<modelo> <matrícula>» («B200 HK900»), con las reglas de Excel (máximo 31 caracteres, sin
     `: \ / ? * [ ]`, sin repetir);
   - va después de las hojas de aeronave de la plantilla;
   - su tabla lleva id y nombre nuevos («Tabla24_2»), y las fórmulas de la hoja y de la tabla usan ese nombre;
   - la copia no lleva los ids de revisión (`xr:uid`), que son opcionales, para no repetirlos;
   - aviso: «Se agregó una hoja para las aeronaves que no tenían: «B200 HK900».».

   Las matrículas se comparan sin guion. Si un vuelo no tiene una aeronave conocida, sale solo en «Resumen
   Vuelos» y se avisa.

6. **HORAS (decisión de Darío):** se llenan todos los meses **hasta el elegido**; los siguientes quedan sin
   pilotos ni los datos de ejemplo de la plantilla. Aparecen los pilotos y copilotos con horas en el mes.
   - **Horas de cada día:** formato `h:mm`, el de los datos de ejemplo de la plantilla, con «Reducir hasta
     ajustar» (decisión de Darío, revisión; ver «Correcciones de la revisión»).
   - **Total del mes y semanas:** `[h]:mm`, para que se vean más de 24 h.
   - **AG18:AG22:** algunas hojas (ENERO a OCTUBRE) traen un ejemplo «ALTO» con relleno rojo; queda vacía y
     sin relleno (excepción aprobada por Darío).
7. **Nivel de fatiga:** los 5 límites (día, quincena, mes, trimestre y año) **al cierre del mes**; el texto es
   «VERDE/AMBAR/ROJO nn %» con el porcentaje truncado. Relleno verde (`FF00B050`), ámbar (`FFFFC000`) o rojo
   (`FFFF0000`) con **letra negra** (`FF000000`). Contraste: 7,3:1 sobre verde, 12,8:1 sobre ámbar y 5,3:1
   sobre rojo; la letra blanca no llega a 4,5:1 en ninguno (2,9:1, 1,6:1 y 4,0:1).
8. **PROGRAMACIÓN:** letras V, R, L, S, E, B (BLANCO), VA y O; los días sin asignar quedan vacíos. La cumplida
   usa la misma regla de la app (`calcularCumplida`). Salen los pilotos y copilotos con algún estado en el mes.
9. **Nombres (decisión de Darío, revisión):** «Capt.» antes del nombre de todos los pilotos y copilotos en los
   tres libros y en la vista previa («Capt. PRUEBA Piloto», «Capt. PRUEBA Copiloto»). No se repite si el nombre
   ya empieza con «Capt». La columna Operador de CONTROL es el texto del vuelo y va sin prefijo (aprobado por Darío).
10. **Código de HORAS (confirmado por Darío):** `4_XCL_AVI_COL_BOG_012`, el de Configuración.

## Correcciones de la revisión de Darío

- **«###» en rojo en las horas del día (HORAS).** Diagnóstico sobre la plantilla original:
  - columnas B:AF de 4,44 de ancho, letra Calibri 11;
  - casillas vacías con formato General; los datos de ejemplo usan `h:mm` (estilo 5) y ninguno llega a 10 h;
  - formato condicional en B10:AF14: letra roja oscura (`FF9C0006`) si el día pasa de 7 h.

  A ese ancho solo cabe hasta «9:59»: «11:00» no cabe y Excel muestra «###». Pasaría igual con el formato de la
  plantilla. El rojo es la regla de más de 7 h y se conserva. Corrección elegida por Darío: «Reducir hasta
  ajustar», en la que Excel achica la letra solo cuando el valor no cabe. No cambia el ancho ni el diseño.

- **Nivel de fatiga ilegible.** La letra de la plantilla no tiene color propio (automático); ahora es negra.
- **Celda AG18 roja de ejemplo** en ENERO–OCTUBRE: queda sin relleno.
- **Nombres** con «Capt.».
- **Aeronaves sin hoja**: hoja nueva en lugar de dejar sus vuelos fuera.
- **Vuelos invisibles en «B200 HK900» (segunda revisión).** Los 4 vuelos estaban escritos y dentro del rango
  de la tabla (A11:R15), y el filtro de la tabla ya no tenía criterios, pero sus filas tenían `hidden="1"`.
  Causa: la hoja «TEXTRON GRAND CARAVAN HK-5429» de la plantilla se guardó con un filtro activo (Piloto =
  «ANDRES HERNANDEZ») que oculta 83 filas, entre ellas la 12. La app copiaba los atributos de esa fila 12 como
  modelo para cada vuelo, incluido `hidden`. Las hojas nuevas se copian de HK-5429, y la hoja HK-5429 misma
  tenía el mismo fallo (con los datos de prueba no tenía vuelos, por eso no se vio). HK-5124 y HK-5195 no
  traen filas ocultas. Corrección: las filas nuevas nunca heredan `hidden`. La prueba
  `los vuelos se ven: filas visibles, dentro de la tabla y sin filtro guardado` (y la generación de
  `salida-pruebas`) lee el libro con exceljs y comprueba en cada hoja de aeronave y en «Resumen Vuelos» que
  ninguna fila de datos esté oculta, que todas estén dentro del rango de la tabla y que el filtro no tenga
  criterios.

## Prueba manual (guía para Darío)

Con el director o el admin:

1. Entra a **Dirección → Aerocivil**. Debe abrir «Aerocivil · Reportes» con el mes actual (diciembre de 2026).
2. Revisa la vista previa: los 3 vuelos del 4 de diciembre (HK900) con «Capt. PRUEBA Piloto» y «Capt. PRUEBA
   Copiloto», las horas de los dos con su nivel de fatiga, y la programación cumplida con sus letras.
3. Cambia a junio de 2026: deben salir los tres mensajes de «no hay» datos. Vuelve a diciembre.
4. Toca los cuatro botones. Cada uno descarga un `.xlsx` y muestra «Se descargó …». El de control de vuelos
   muestra además el aviso de las hojas agregadas («B200 HK900» y «C208 HK901»; las dos están activas).
5. Abre cada archivo en Excel. No debe pedir reparación. Lo que hay que revisar en cada uno está en el reporte de
   la revisión (CONTROL: hojas nuevas; HORAS: horas del día, fatiga y AG18; PROGRAMACIÓN: nombres).

Los mismos cuatro libros, generados con los datos de prueba de la base, están en `salida-pruebas/` (no se
suben al repositorio).

Para regenerarlos: se vuelcan los datos con una consulta de **solo lectura**
(`npx supabase db query --remote --read-only -f <consulta.sql>`, que lee compania, aeronaves con `activa`,
tripulantes, vuelos y horas importadas desde el 1 de noviembre del año anterior y la programación del año) a
`salida-pruebas/datos-reales.json`, y se corre:

```powershell
$env:SALIDA_PRUEBAS='1'; npx.cmd vitest run src/features/aerocivil/services/salidaPruebas.test.ts
```

Sin esa variable, la prueba se omite en `npm run test`.

## Observaciones para revisar

- Los bloques por aeronave de «Resumen Vuelos» (gráficos y conteos) tienen escritas en sus fórmulas las
  matrículas de la plantilla sin guion («HK5429») y sus modelos («C208B», «PA31», «PA31T»). Una aeronave nueva
  no aparece en esos bloques, pero sí en los totales del DASHBOARD. Una matrícula registrada con guion
  («HK-5429») tampoco la cuentan esos bloques. Cambiarlos sería cambiar el diseño de la plantilla.
  **Pendiente para la Fase 9 (decisión de Darío):** cargar las matrículas reales escritas como en la plantilla
  o comparar sin guion.
- Las listas de festivos de la plantilla de PROGRAMACIÓN quedan como vienen. (Desde la Fase 7.3 se llenan con los
  festivos del año: [ADR-0012](ADR-0012-festivos-cartas-y-archivo.md).)
- `exceljs` (solo desarrollo) suma avisos moderados de `npm audit` por dependencias suyas; no llega al build.

## Pendiente

- PDF de los reportes: hecho en la Fase 7.2 ([ADR-0011](ADR-0011-reportes-aerocivil-pdf.md)). Cartas y archivo: Fase 7.3.
- Bloques por aeronave de «Resumen Vuelos»: Fase 9 (ver «Observaciones para revisar»).
