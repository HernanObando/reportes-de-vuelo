# ADR-0010 — Reportes Aerocivil en Excel (Fase 7.1)

Estado: aceptada. Sigue el patrón de [ADR-0005](ADR-0005-patron-pantallas.md). Las cuentas viven en
`src/domain/reportesAerocivil.ts` (100 % de cobertura) y usan las reglas de horas, límites y programación ya
existentes (ADR-0003, ADR-0004, ADR-0009). La escritura del Excel vive en `src/lib/excel/`. Referencia del
prototipo: `genXLSX` y las funciones de las tres plantillas.

## Qué se hizo

- **Dirección → Aerocivil → Reportes** (`/direccion/aerocivil/reportes`, director y admin; `/direccion/aerocivil`
  lleva ahí). Selector de mes (por defecto, el mes actual) y cuatro botones:
  - **Control de vuelos**: una hoja por aeronave con los vuelos de enero al mes elegido;
  - **Horas de pilotos**: minutos por día, total del mes, semanas y nivel de fatiga;
  - **Programación cumplida** (título «PROGRAMACION CUMPLIDA PILOTOS») y **Programación programada**: el libro
    del año, una hoja por mes.
- **Vista previa** del mes con las mismas funciones que llenan el Excel: vuelos del mes, horas por piloto con el
  nivel de fatiga y la programación cumplida. Si no hay datos, lo dice («No hay vuelos registrados en junio de
  2026.»). Al descargar, aviso «Se descargó …» y los avisos de la generación (por ejemplo, aeronaves sin hoja).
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
   (la fórmula se conserva). No se cambian estilos, anchos, combinaciones, formatos condicionales ni hojas. Los
   formatos nuevos (`[h]:mm`, rellenos de fatiga) se agregan como estilos nuevos al final; los estilos
   existentes no se tocan. Solo se reescriben las partes del archivo que cambian (por ejemplo, `styles.xml`
   de PROGRAMACIÓN queda idéntico). Excel recalcula al abrir.
4. **CONTROL (decisión de Darío, como el prototipo):** cada hoja lleva los vuelos **de enero al mes elegido**,
   ordenados por fecha y hora de encendido; «Resumen Vuelos» lleva los mismos vuelos. «Equipo» es el modelo de la aeronave. La celda I2 llevaba
   `TODAY()`: se reemplaza por la **fecha de generación** (si no, cambiaría cada vez que se abre). También se
   llena la fecha del DASHBOARD («Última actualización: DD/MM/AAAA HH:MM», hora de
   Bogotá).
5. **Aeronaves sin hoja (decisión de Darío, como el prototipo):** la plantilla trae una hoja por aeronave de la
   flota real (HK-5429, HK-5124, HK-5195). Si una aeronave no tiene hoja, sus vuelos no salen y se avisa:
   «Aeronaves sin hoja en la plantilla (sus vuelos no salen en el libro): HK900.» Las matrículas se comparan
   sin guion.
6. **HORAS (decisión de Darío):** se llenan todos los meses **hasta el elegido**; los siguientes quedan sin
   pilotos ni los datos de ejemplo de la plantilla. Aparecen los pilotos y copilotos con horas en el mes.
   Total y semanas en `[h]:mm`.
7. **Nivel de fatiga:** los 5 límites (día, quincena, mes, trimestre y año) **al cierre del mes**; el texto es
   «VERDE/AMBAR/ROJO nn %» con el porcentaje truncado, y la celda en verde (`FF00B050`), ámbar (`FFFFC000`) o
   rojo (`FFFF0000`).
8. **PROGRAMACIÓN:** letras V, R, L, S, E, B (BLANCO), VA y O; los días sin asignar quedan vacíos. La cumplida
   usa la misma regla de la app (`calcularCumplida`). Salen los pilotos y copilotos con algún estado en el mes.
9. **Nombres** tal como están en Tripulación (el prototipo anteponía «CAP.»).

## Prueba manual (guía para Darío)

Con el director o el admin:

1. Entra a **Dirección → Aerocivil**. Debe abrir «Aerocivil · Reportes» con el mes actual (diciembre de 2026).
2. Revisa la vista previa: los 3 vuelos del 4 de diciembre (HK900), las horas de PRUEBA Piloto y PRUEBA
   Copiloto con su nivel de fatiga, y la programación cumplida con sus letras.
3. Cambia a junio de 2026: deben salir los tres mensajes de «no hay» datos. Vuelve a diciembre.
4. Toca los cuatro botones. Cada uno descarga un `.xlsx` y muestra «Se descargó …». El de control de vuelos
   muestra además el aviso de HK900 (tiene vuelos pero no tiene hoja en la plantilla; HK901 tampoco tiene
   hoja, pero no tiene vuelos). Ese libro sale sin vuelos (ni en las hojas ni en «Resumen Vuelos»); es lo
   esperado con los datos de prueba.
5. Abre cada archivo en Excel. No debe pedir reparación. Compara:
   - **Horas**, hoja DICIEMBRE: nombres, horas del día 4, total, semanas y nivel de fatiga con su color.
   - **Programación cumplida y programada**, hoja DIC: título, letras y colores como en la app.
   - **Control de vuelos**: encabezado (código, revisión y fecha de generación) y DASHBOARD.
   - En los tres: el código, la revisión y la fecha de Configuración arriba a la derecha.

Los mismos cuatro libros, generados con los datos de prueba de la base, están en `salida-pruebas/` (no se
suben al repositorio).

Para regenerarlos: se vuelcan los datos con una consulta de **solo lectura**
(`npx supabase db query --remote --read-only -f <consulta.sql>`, que lee compania, aeronaves, tripulantes,
vuelos y horas importadas desde el 1 de noviembre del año anterior y la programación del año) a
`salida-pruebas/datos-reales.json`, y se corre:

```powershell
$env:SALIDA_PRUEBAS='1'; npx.cmd vitest run src/features/aerocivil/services/salidaPruebas.test.ts
```

Sin esa variable, la prueba se omite en `npm run test`.

## Observaciones para revisar

- Las plantillas de ENERO a OCTUBRE de HORAS traen la celda AG18 con relleno rojo de ejemplo: se borró el
  texto «ALTO», el color se conserva porque no se cambian estilos de la plantilla.
- El código de HORAS en Configuración (`4_XCL_AVI_COL_BOG_012`) no es igual al texto de la plantilla
  (`4_XCL_COL_BOG_012`). Sale el de Configuración.
- Las listas de festivos de la plantilla de PROGRAMACIÓN quedan como vienen.
- `exceljs` (solo desarrollo) suma avisos moderados de `npm audit` por dependencias suyas; no llega al build.

## Pendiente

- PDF de los reportes: Fase 7.2. Cartas y archivo: Fase 7.3.
