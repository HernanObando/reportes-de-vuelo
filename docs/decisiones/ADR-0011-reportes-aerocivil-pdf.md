# ADR-0011 — Reportes Aerocivil en PDF (Fase 7.2)

Estado: aceptada y **aprobada por Darío** (5 de diciembre de 2026; peso de 0,6–0,9 MB por PDF y fecha larga en
la celda «Hoy» aprobados). Sigue [ADR-0005](ADR-0005-patron-pantallas.md) y
[ADR-0010](ADR-0010-reportes-aerocivil-excel.md). El PDF se dibuja **a partir del libro de Excel ya llenado en la
Fase 7.1**: misma estructura, colores, bordes, nombres, letra y tamaño. El dibujo vive en `src/lib/pdf/`.
Referencia del prototipo: el dibujante `XP` (pasado a TypeScript y ampliado, sin copiar código).

## Qué se hizo

- En **Dirección → Aerocivil → Reportes**, un botón **«PDF»** al lado del de Excel de cada libro (nombres
  accesibles «Descargar control de vuelos en PDF», etc.). La programación programada no tiene PDF.
- **Control de vuelos** (A3 horizontal): una sección por cada hoja de aeronave con vuelos de enero al mes, con
  toda la hoja (encabezado y vuelos). Si una aeronave no cabe en una página, sigue en la siguiente con el
  encabezado de la hoja (filas 1–11) repetido arriba.
- **Horas de pilotos** (carta horizontal): la hoja del mes y sus hojas extra («DICIEMBRE (2)»…), filas 1–30
  (el reporte con el logo).
- **Programación cumplida** (carta horizontal): la hoja del mes y sus hojas extra («DIC (2)»…).
- Si no hay datos, no se genera nada y se avisa: «No hay vuelos registrados de enero a junio de 2026 en
  ninguna aeronave: no se generó el PDF de control de vuelos.», «Ningún piloto tiene horas en junio de 2026:
  …», «No hay programación cumplida en junio de 2026: …». En ese caso no se descarga la letra.
- Al descargar: «Se descargó CONTROL_VUELOS_2026-12.pdf.» y los avisos del Excel (hojas agregadas).

## Decisiones

1. **Librerías (decisión de Darío):** `pdf-lib` 1.17.1 y `@pdf-lib/fontkit` 1.1.1 (dependencias, versión
   exacta) escriben el PDF. `pdfjs-dist` 6.5.438 queda **solo en desarrollo**: es la segunda librería, la que
   lee los PDF en las pruebas (páginas, textos y letras incrustadas). El PDF se carga solo al pedirlo
   (`import('@/lib/pdf')`): el build lo deja en un archivo aparte de 1,16 MB (516 kB comprimido).
2. **Letra (decisión de Darío):** Carlito, TTF oficial de Google Fonts (`google/fonts`, `ofl/carlito`), con
   licencia SIL OFL 1.1 (`src/assets/fuentes/OFL.txt`). Tiene las mismas medidas que Calibri, la letra de las
   plantillas, así que los textos ocupan lo mismo que en Excel. Se descarga del propio sitio una vez por sesión.
3. **La letra va completa en el PDF.** El subconjunto de `@pdf-lib/fontkit` 1.1.1 deja a Carlito sin la mayoría
   de sus glifos (el lector solo dibujaba algunas letras). Con la letra completa todo se ve bien, pero cada PDF
   pesa entre 0,6 y 1 MB (con subconjunto serían ~60 kB). Solo se incrustan las variantes que se usan (normal,
   negrita, cursiva, negrita cursiva).
4. **Sin ligaduras ni interletraje**, como Excel: con la ligadura «ti» salía «Fati ga». Se apagan al medir y al
   incrustar.
5. **Medidas de la letra con fontkit.** `pdf-lib` calcula mal el alto de la letra (resta el descenso en unidades
   de la fuente a un alto ya escalado); el ascenso y el descenso se toman de fontkit.
6. **Tamaño de página (decisión de Darío):** CONTROL en A3 horizontal (la letra queda en ~7,5 pt); HORAS y
   PROGRAMACIÓN en carta horizontal. Margen de 22 pt. La hoja se reduce para caber a lo ancho (nunca se agranda).
7. **CONTROL: toda la hoja, de enero al mes (decisión de Darío),** igual que el Excel. Salen las aeronaves con
   algún vuelo en ese periodo.
8. **HORAS: solo el reporte (decisión de Darío):** filas 1–30. Las imágenes de referencia («Máximas horas…»)
   de la fila 29 hacia abajo no se dibujan.
9. **Cómo se dibuja cada celda**, como Excel:
   - ancho de columna según ECMA-376 (dígito de 7 px) y alto de fila en puntos;
   - colores de tema con su matiz, paleta indexada y colores propios;
   - bordes por estilo (fino, medio, grueso, punteado, discontinuo, doble), en celdas combinadas solo el
     contorno;
   - formatos de número: `h:mm`, `[h]:mm`, `h:mm:ss`, `dd/mm/yyyy`, fecha larga del sistema `[$-F800]`, días y
     meses en español, coma decimal y punto de miles;
   - alineación «General»: números a la derecha, texto a la izquierda; ajuste de línea; **«Reducir hasta
     ajustar»** achica la letra;
   - un texto que no cabe sigue sobre las celdas vacías de al lado y se recorta; un número que no cabe sale
     como «###».
10. **Formato condicional** que se evalúa: comparaciones de celda (todos los operadores), expresiones
    `celda op valor` o `celda op celda` y `COINCIDIR(celda; 'Hoja'!rango; 0) > 0` (festivos). Si una hoja tiene
    otra regla, el PDF lo avisa («formato condicional no dibujado»). Con las tres plantillas no hay avisos.
11. **Estilos de tabla:** las tablas de CONTROL usan el estilo integrado «TableStyleLight8» (encabezado negro con
    letra blanca en negrita, contorno y líneas entre filas). Su definición se tomó tal cual de
    `presetTableStyles.xml` (ECMA-376, copia de Apache POI). Orden de prioridad: formato condicional, luego el
    formato de la celda, luego la tabla. La letra de la celda gana a la de la tabla solo si tiene un color
    propio. Es una aproximación documentada: Excel no publica su regla exacta.
12. **Fecha larga del sistema** (`[$-F800]`, celda «Hoy» de CONTROL): se muestra como en un equipo en español de
    Colombia («sábado, 5 de diciembre de 2026»). En Excel depende de la configuración del equipo que lo abre.
    El formato integrado 14 se muestra `dd/mm/yyyy`.
13. **Imágenes:** PNG y JPEG (el logo). Se dibujan solo si caben completas en las filas y columnas del PDF. La
    firma de ENERO (dibujo a mano, EMF) no se dibuja.

## Prueba manual (guía para Darío)

Con el director o el admin:

1. Entra a **Dirección → Aerocivil → Reportes** con diciembre de 2026. Al lado de «Descargar control de
   vuelos», «Descargar horas de pilotos» y «Descargar programación cumplida» debe haber un botón **PDF**. La
   programación programada no tiene botón PDF.
2. Toca **PDF** de control de vuelos. Mientras trabaja dice «Generando PDF…»; después, «Se descargó
   CONTROL_VUELOS_2026-12.pdf.» y el aviso de las hojas agregadas.
3. Abre el PDF y ponlo al lado del Excel de control de vuelos (botón de al lado). Debe verse la hoja de HK900
   con sus 4 vuelos (noviembre y diciembre): encabezado negro, «Hoy» con la fecha larga, código y revisión,
   columnas de tiempo en gris y «Capt.» antes de los nombres.
4. Haz lo mismo con **horas de pilotos**: logo, domingos en rojo (y los días 1, 8, 15, 22 y 29, que la
   plantilla trae en rojo), las 11:00 del día 4, semanas, y «ROJO 122 %» con letra negra sobre rojo.
5. Y con **programación cumplida**: letras V, L, R con sus colores, festivos 8 y 25 en rojo y las tablas de
   festivos y abreviaturas.
6. Cambia a junio de 2026 y toca los tres botones PDF: debe salir el mensaje de que no hay datos y no se
   descarga nada.

Los tres PDF de diciembre, generados con los datos de prueba de la base, están en `salida-pruebas/` al lado de
los Excel (no se suben al repositorio). Se regeneran con el mismo comando de ADR-0010:

```powershell
$env:SALIDA_PRUEBAS='1'; npx.cmd vitest run src/features/aerocivil/services/salidaPruebas.test.ts
```

## Observaciones para revisar

- **Peso del PDF:** ~0,6 MB (control) y ~0,9 MB (horas y programación), por la letra completa (decisión 3).
- En HORAS, las filas 8 y 9 de las columnas B, I, P, W y AD tienen letra roja escrita en la plantilla; el PDF la
  respeta, igual que Excel.
- La lista de festivos de HORAS (hoja «LISTA ») tiene fechas de 2021 y 2022: en 2026 no colorea ningún día. La
  de PROGRAMACIÓN sí marca el 8 y el 25 de diciembre. **Corregido en la Fase 7.3**
  ([ADR-0012](ADR-0012-festivos-cartas-y-archivo.md)): las listas se llenan con los festivos del año.
- La fecha larga de «Hoy» depende del equipo en Excel (decisión 12).

## Pendiente

- Archivo en la base y estadísticas: hecho en la Fase 7.3 ([ADR-0012](ADR-0012-festivos-cartas-y-archivo.md)).
