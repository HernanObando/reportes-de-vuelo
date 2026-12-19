// Generación de los libros de Excel sobre las plantillas de la compañía (Fase 7.1, ADR-0010).
// La app lo carga bajo demanda (import dinámico) para no sumar JSZip a la carga inicial.
export {
  COLUMNAS_DE_VUELOS,
  FILA_ENCABEZADO_AERONAVE,
  generarLibroControl,
  type DatosLibroControl,
  type HojaDeAeronave,
  type ResultadoControl,
} from './controlVuelos'
export { generarLibroHoras, ULTIMA_FILA_DEL_REPORTE, type DatosLibroHoras } from './horasPilotos'
export { generarLibroProgramacion, type DatosLibroProgramacion } from './programacionPilotos'
// Bitácora de horas de pilotos con el formato definitivo de Darío (Fase 9.3a, ADR-0019).
export { generarLibroBitacora, type DatosLibroBitacora } from './bitacoraPilotos'
export { ErrorDePlantilla, type ResultadoLibro } from './libroExcel'
// Firma del Director de operaciones en HORAS y PROGRAMACIÓN (Fase 9.3c, ADR-0022).
export type { FirmaDelMes, FirmaParaLibro } from './firmaEnHoja'
// Libro con una hoja por tabla: «Bases de datos» → Exportar a Excel (Fase 8.1, ADR-0013).
export { generarLibroDeTablas, letraDeColumna } from './libroDeTablas'
// Lectura de libros anteriores de la compañía: «Aerocivil → Importar» (Fase 8.2, ADR-0014).
export { ErrorDeLectura, leerLibro } from './lectorExcel'
