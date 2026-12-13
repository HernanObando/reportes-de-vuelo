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

/** Fracción de día de una celda: exceljs entrega como fecha las celdas con formato de hora. */
function fraccionDeDia(valor: ExcelJS.CellValue): number {
  if (valor instanceof Date) return valor.getTime() / 86_400_000 + 25_569
  if (typeof valor === 'number') return valor
  if (valor !== null && typeof valor === 'object' && 'result' in valor) {
    return fraccionDeDia(valor.result as ExcelJS.CellValue)
  }
  return 0
}

/**
 * Horas (HH:MM) de una fila de la primera hoja, en las columnas pedidas. Las celdas de horas guardan
 * fracciones de día; una celda vacía cuenta como 00:00.
 */
export async function horasDeLaFila(
  datos: Buffer,
  fila: number,
  columnas: readonly string[],
): Promise<string[]> {
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.load(new Uint8Array(datos).buffer)
  const hoja = libro.worksheets[0]
  return columnas.map((columna) => {
    const minutos = Math.round(fraccionDeDia(hoja.getCell(`${columna}${fila}`).value) * 1440)
    return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`
  })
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
