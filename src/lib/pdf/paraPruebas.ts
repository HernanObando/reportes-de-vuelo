/// <reference types="node" />
/**
 * Utilidades SOLO para las pruebas de src/lib/pdf (no se importan desde la aplicación): leer la
 * letra (Carlito y Liberation Sans) del disco y abrir el PDF generado con una segunda librería (pdfjs-dist, solo
 * lectura) para leer sus páginas, textos y fuentes incrustadas.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { FuentesCarta } from './carta'
import type { FuentesPdf } from './escritorPdf'

const leer = (archivo: string) =>
  new Uint8Array(readFileSync(resolve(process.cwd(), 'src/assets/fuentes', archivo)))

export function leerFuentes(): FuentesPdf {
  return {
    normal: leer('Carlito-Regular.ttf'),
    negrita: leer('Carlito-Bold.ttf'),
    cursiva: leer('Carlito-Italic.ttf'),
    negritaCursiva: leer('Carlito-BoldItalic.ttf'),
  }
}

/** Letras de las cartas: Carlito (cuerpo) y Liberation Sans (firma). */
export function leerFuentesCarta(): FuentesCarta {
  return {
    cuerpo: leer('Carlito-Regular.ttf'),
    cuerpoNegrita: leer('Carlito-Bold.ttf'),
    firma: leer('LiberationSans-Regular.ttf'),
    firmaNegrita: leer('LiberationSans-Bold.ttf'),
  }
}

export interface PdfLeido {
  paginas: number
  /** Tamaño de cada página en puntos. */
  tamanos: { ancho: number; alto: number }[]
  /** Textos de cada página, en el orden en que pdfjs los entrega. */
  textos: string[][]
}

/** Abre el PDF con pdfjs-dist (el lector de Firefox) y lee el texto de cada página. */
export async function leerPdf(datos: Uint8Array): Promise<PdfLeido> {
  // pdfjs se queda con el ArrayBuffer: se le pasa una copia.
  const tarea = getDocument({ data: datos.slice(), useSystemFonts: false })
  const pdf = await tarea.promise
  const textos: string[][] = []
  const tamanos: { ancho: number; alto: number }[] = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const pagina = await pdf.getPage(n)
    const [, , ancho, alto] = pagina.view
    tamanos.push({ ancho, alto })
    const contenido = await pagina.getTextContent()
    textos.push(contenido.items.flatMap((i) => ('str' in i && i.str !== '' ? [i.str] : [])))
  }
  const paginas = pdf.numPages
  await tarea.destroy()
  return { paginas, tamanos, textos }
}

/** Fuentes incrustadas en el PDF: nombre (sin el prefijo del subconjunto) y si traen el .ttf. */
export async function fuentesIncrustadas(
  datos: Uint8Array,
): Promise<{ nombre: string; conArchivo: boolean }[]> {
  const doc = await PDFDocument.load(datos)
  const fuentes: { nombre: string; conArchivo: boolean }[] = []
  for (const [, objeto] of doc.context.enumerateIndirectObjects()) {
    if (!(objeto instanceof PDFDict)) continue
    if (objeto.get(PDFName.of('Type')) !== PDFName.of('FontDescriptor')) continue
    const nombre = objeto
      .get(PDFName.of('FontName'))
      ?.toString()
      .replace(/^\/([A-Z]{6}\+)?/, '')
    const archivo = objeto.get(PDFName.of('FontFile2'))
    fuentes.push({
      nombre: nombre ?? '',
      conArchivo: archivo !== undefined && doc.context.lookup(archivo) instanceof PDFRawStream,
    })
  }
  return fuentes
}
