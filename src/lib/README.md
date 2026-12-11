# src/lib

Adaptadores de infraestructura. Los servicios de cada módulo (`features/*/services`) usan esta capa; los
componentes y los hooks nunca la llaman directamente (lo comprueba `npm run lint`).

Contenido actual:

- `supabase.ts`: cliente de Supabase para el frontend (Fase 1.2). Usa la URL y la clave publicable de
  `.env.local` (ver `.env.example`). Nunca la clave secreta ni la `service_role`.
- `database.types.ts`: tipos de la base de datos generados con
  `npx supabase gen types --lang typescript --remote`. No se edita a mano; Prettier lo ignora.
  **Excepción temporal (Fase 9.2d, ADR-0018)**: las tablas `paquetes_de_documentos`, `adjuntos_archivados` y
  `retencion_pospuesta` y las funciones `documentos_archivables`, `archivar_documentos` y `uso_de_almacenamiento` se
  escribieron a mano porque su migración aún no está aplicada; al aplicarla se regenera el archivo completo.
- `errores.ts`: traduce los errores de Supabase (PostgREST y Storage) a `ErrorDeDatos` con el mensaje en
  español. Los services lo usan con `aErrorDeDatos` (Fase 3.1, ADR-0005).
- `archivos.ts`: `nombreDeArchivoSeguro` para las rutas de Storage, sin tildes ni espacios (Fase 3.1).
- `zip.ts`: `armarZip` arma un ZIP en el navegador con jszip (Fase 9.2d, copia de los documentos de un mes). Se
  carga solo al descargar (`import('@/lib/zip')`).

- `excel/`: libros de Excel sobre las plantillas de la compañía (Fase 7.1, ADR-0010). `libroExcel.ts` abre
  el `.xlsx` con jszip y escribe solo valores en las celdas; `controlVuelos.ts`, `horasPilotos.ts` y
  `programacionPilotos.ts` llenan cada plantilla. Las hojas se pueden copiar con su tabla (nombre e id nuevos),
  para más de 5 pilotos o para una aeronave sin hoja. Se carga solo al descargar (`import('@/lib/excel')`).
  `paraPruebas.ts` es solo para las pruebas (lee las plantillas del disco y abre los libros con exceljs).
- `pdf/`: PDF de las hojas de un libro ya llenado (Fase 7.2, ADR-0011). `lectorLibro.ts` lee celdas, filas,
  columnas, combinadas, formato condicional, tablas e imágenes; `estilosLibro.ts` y `estilosDeTabla.ts` los
  colores, letras, rellenos y bordes; `formatoNumero.ts` el texto que muestra Excel (`h:mm`, `[h]:mm`, fechas en
  español); `condiciones.ts` evalúa el formato condicional; `planDeHoja.ts` arma cada página (sin pdf-lib) y
  `escritorPdf.ts` la dibuja con pdf-lib y la letra Carlito. Se carga solo al descargar (`import('@/lib/pdf')`).
  `paraPruebas.ts` es solo para las pruebas (lee la letra del disco y abre los PDF con pdfjs-dist).
  `carta.ts` (Fase 7.3, ADR-0012) dibuja las cartas de la Dirección de Operaciones (certificación de horas y
  estadística del mes) con la estructura de la carta de Word de la compañía, en Carlito y Liberation Sans.
- `excel/` (Fase 7.3): las hojas y celdas de las plantillas salen del mapa `src/domain/plantillas.ts`;
  `hojaDelMes.ts` además quita los rojos escritos a mano, llena la lista de festivos del año y amplía la regla
  de festivos. `huellas.test.ts` comprueba que el mapa no cambió los libros.
  `libroDeTablas.ts` (Fase 8.1, ADR-0013) escribe un libro nuevo con una hoja por tabla (encabezado en negrita y
  fijo, anchos según el contenido) con jszip, para «Bases de datos → Exportar a Excel»; no usa plantilla.
  `lectorExcel.ts` (Fase 8.2, ADR-0014) lee un .xlsx (jszip y DOMParser, sin dependencia nueva) y devuelve las celdas
  de cada hoja con el último valor calculado de las fórmulas; límite de 20 000 filas y 100 columnas por hoja.
