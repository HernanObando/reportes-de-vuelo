/**
 * Firma del Director de operaciones en las hojas de mes de HORAS y PROGRAMACIÓN (Fase 9.3c,
 * ADR-0022): la imagen sobre los guiones de la firma y el nombre en la fila de abajo. La celda
 * de los guiones de cada hoja está en el mapa de plantillas (lineaDeFirma). El PDF se dibuja
 * desde el libro, así que la firma sale también en el PDF.
 */
import { ubicarFirmaEnHoja } from '@/domain/firmaDirector'
import { letraDeColumna, separarReferencia, type LibroExcel } from './libroExcel'

/** Firma que se pone en un libro: PNG ya procesado (fondo transparente) y nombre del director. */
export interface FirmaParaLibro {
  png: Uint8Array
  /** Tamaño de la imagen en píxeles (solo cuenta la proporción). */
  ancho: number
  alto: number
  nombre: string
}

/** Firma para las hojas de un mes ("AAAA-MM"): las del mes elegido y sus hojas extra. */
export interface FirmaDelMes {
  anioMes: string
  firma: FirmaParaLibro
}

/** Filas de arriba de la línea que puede ocupar la imagen. */
const FILAS_PARA_LA_IMAGEN = 6

/** Nombre de la imagen dentro del libro (lo muestra Excel al seleccionarla). */
const NOMBRE_DE_LA_IMAGEN = 'Firma del Director de operaciones'

/** Ancho en puntos de una columna de `caracteres` (ECMA-376, 18.3.1.13, dígito de 7 px). */
export function caracteresAPuntos(caracteres: number): number {
  const pixeles = Math.trunc(((256 * caracteres + Math.trunc(128 / 7)) / 256) * 7)
  return pixeles * 0.75
}

/** Pone la firma (imagen y nombre) en la hoja, sobre los guiones de `lineaDeFirma` ("W25"). */
export async function firmarHoja(
  libro: LibroExcel,
  nombreHoja: string,
  lineaDeFirma: string,
  firma: FirmaParaLibro,
): Promise<void> {
  const hoja = await libro.hoja(nombreHoja)
  const { columna, fila } = separarReferencia(lineaDeFirma)
  const rango = hoja.rangoCombinado(lineaDeFirma)
  const anchos: number[] = []
  for (let c = rango.c1; c <= rango.c2; c++) {
    anchos.push(caracteresAPuntos(hoja.caracteresDeColumna(c)))
  }
  const altosArriba: number[] = []
  for (let f = fila - 1; f >= Math.max(1, fila - FILAS_PARA_LA_IMAGEN); f--) {
    altosArriba.push(hoja.altoDeFila(f))
  }
  const u = ubicarFirmaEnHoja({
    anchos,
    altoDeLaLinea: hoja.altoDeFila(fila),
    altosArriba,
    imagen: { ancho: firma.ancho, alto: firma.alto },
  })
  hoja.texto(`${letraDeColumna(columna)}${fila + 1}`, firma.nombre.trim())
  await libro.agregarImagen(
    nombreHoja,
    firma.png,
    {
      columna: rango.c1 + u.columna,
      fila: fila - u.filasArriba,
      dx: u.dx,
      dy: u.dy,
      ancho: u.tamano.ancho,
      alto: u.tamano.alto,
    },
    NOMBRE_DE_LA_IMAGEN,
  )
}
