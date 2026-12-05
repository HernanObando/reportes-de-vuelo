// Generación de los libros de Excel sobre las plantillas de la compañía (Fase 7.1, ADR-0010).
// La app lo carga bajo demanda (import dinámico) para no sumar JSZip a la carga inicial.
export { generarLibroControl, type DatosLibroControl } from './controlVuelos'
export { generarLibroHoras, type DatosLibroHoras } from './horasPilotos'
export { generarLibroProgramacion, type DatosLibroProgramacion } from './programacionPilotos'
export { ErrorDePlantilla, type ResultadoLibro } from './libroExcel'
