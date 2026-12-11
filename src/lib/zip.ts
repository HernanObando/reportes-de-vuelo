/**
 * Armado de archivos ZIP en el navegador con JSZip (ya es dependencia por los libros de Excel).
 * La app lo carga bajo demanda (import dinámico) para no sumar JSZip a la carga inicial.
 */
import JSZip from 'jszip'

export interface EntradaDelZip {
  /** Ruta dentro del ZIP, con carpetas separadas por "/". */
  ruta: string
  datos: Uint8Array
}

/** ZIP comprimido (DEFLATE) con las entradas en el orden dado. */
export async function armarZip(entradas: readonly EntradaDelZip[]): Promise<Uint8Array> {
  const zip = new JSZip()
  for (const { ruta, datos } of entradas) zip.file(ruta, datos)
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
