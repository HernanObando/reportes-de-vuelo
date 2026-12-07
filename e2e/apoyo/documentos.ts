/** Lectura de los Excel y PDF descargados (exceljs y pdf-lib, ya instaladas en el proyecto). */
import ExcelJS from 'exceljs'
import { PDFDocument } from 'pdf-lib'

/** Textos de cada hoja del libro (lo que muestra cada celda con algún valor). */
export async function textosDelLibro(datos: Buffer): Promise<Map<string, string[]>> {
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.load(new Uint8Array(datos).buffer)
  const hojas = new Map<string, string[]>()
  libro.eachSheet((hoja) => {
    const textos: string[] = []
    hoja.eachRow({ includeEmpty: false }, (fila) => {
      fila.eachCell({ includeEmpty: false }, (celda) => {
        // Las celdas secundarias de una combinación repiten la principal (y exceljs falla al leer su
        // texto si la principal está vacía): se saltan.
        if (celda.isMerged && celda.master.address !== celda.address) return
        const t = celda.text?.trim()
        if (t) textos.push(t)
      })
    })
    hojas.set(hoja.name, textos)
  })
  return hojas
}

export interface ResumenPdf {
  paginas: number
  /** Ancho y alto de cada página, en puntos. */
  tamanos: { ancho: number; alto: number }[]
}

export async function resumenDelPdf(datos: Buffer): Promise<ResumenPdf> {
  const doc = await PDFDocument.load(new Uint8Array(datos))
  return {
    paginas: doc.getPageCount(),
    tamanos: doc.getPages().map((p) => {
      const { width, height } = p.getSize()
      return { ancho: width, alto: height }
    }),
  }
}
