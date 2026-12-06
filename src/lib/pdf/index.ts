// PDF de los libros de Excel ya generados (Fase 7.2, ADR-0011): mismas celdas, colores, bordes y
// formatos, con la letra Carlito incrustada. La app lo carga bajo demanda (import dinámico) para no
// sumar pdf-lib a la carga inicial.
export {
  generarPdfDeLibro,
  type FuentesPdf,
  type OpcionesPdf,
  type ResultadoPdf,
} from './escritorPdf'
export type { FormatoPagina, TrabajoDeHoja } from './planDeHoja'

/** Carta horizontal (11 × 8,5 in) con margen de 0,3 in, como el prototipo. */
export const CARTA_HORIZONTAL = { ancho: 792, alto: 612, margen: 22 } as const

/** A3 horizontal (420 × 297 mm) con margen de 0,3 in. */
export const A3_HORIZONTAL = { ancho: 1190.55, alto: 841.89, margen: 22 } as const

// Cartas de la Dirección de Operaciones (Fase 7.3, ADR-0012): certificación y estadística.
export { generarPdfDeCarta, type FuentesCarta, type ResultadoCarta } from './carta'
