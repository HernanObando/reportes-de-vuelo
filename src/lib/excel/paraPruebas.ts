/// <reference types="node" />
/**
 * Utilidades SOLO para las pruebas de src/lib/excel (no se importan desde la aplicación):
 * leer las plantillas del disco, abrir el resultado con una segunda librería (exceljs, solo
 * lectura) y comparar la estructura de las hojas con la plantilla.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { elementos, parsearXml } from './libroExcel'

export type NombrePlantilla = 'control-vuelos' | 'horas-pilotos' | 'programacion-pilotos'

export function leerPlantilla(nombre: NombrePlantilla): Uint8Array {
  return new Uint8Array(
    readFileSync(resolve(process.cwd(), `src/assets/plantillas/${nombre}.xlsx`)),
  )
}

/** Carpeta ignorada por git con los libros generados para revisar a mano en Excel. */
export const CARPETA_SALIDA = resolve(process.cwd(), 'salida-pruebas')

/** ¿Se pidió generar los libros de revisión? (SALIDA_PRUEBAS=1 y el volcado de datos existe). */
export function generarSalidaDePruebas(): boolean {
  return (
    process.env.SALIDA_PRUEBAS === '1' && existsSync(resolve(CARPETA_SALIDA, 'datos-reales.json'))
  )
}

export function leerJsonDeSalida<T>(nombre: string): T {
  return JSON.parse(readFileSync(resolve(CARPETA_SALIDA, nombre), 'utf8')) as T
}

export function guardarEnSalida(nombre: string, datos: Uint8Array): string {
  mkdirSync(CARPETA_SALIDA, { recursive: true })
  const ruta = resolve(CARPETA_SALIDA, nombre)
  writeFileSync(ruta, datos)
  return ruta
}

/** Todas las partes XML del libro (ruta → texto). */
export async function partesXml(datos: Uint8Array): Promise<Map<string, string>> {
  const zip = await JSZip.loadAsync(datos)
  const partes = new Map<string, string>()
  for (const ruta of Object.keys(zip.files)) {
    if (/\.(xml|rels)$/.test(ruta)) partes.set(ruta, await zip.files[ruta].async('string'))
  }
  return partes
}

/** Abre el libro con exceljs (segunda librería, solo lectura). */
export async function abrirConExcelJs(datos: Uint8Array): Promise<ExcelJS.Workbook> {
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.load(new Uint8Array(datos).buffer)
  return libro
}

/**
 * Estructura de una hoja sin sus celdas: todo menos <sheetData> y <dimension> (columnas,
 * celdas combinadas, formato condicional, validaciones, impresión…). Debe ser igual a la
 * de la plantilla.
 */
export function estructuraDeHoja(xml: string): string {
  const doc = parsearXml(xml, 'hoja')
  for (const nombre of ['sheetData', 'dimension']) {
    for (const el of elementos(doc, nombre)) el.remove()
  }
  // La selección de la pestaña puede cambiar en las copias, que no llevan id de revisión.
  for (const v of elementos(doc, 'sheetView')) v.removeAttribute('tabSelected')
  for (const el of elementos(doc, '*')) {
    for (const atributo of Array.from(el.attributes)) {
      if (atributo.localName === 'uid' && atributo.prefix !== null) el.removeAttributeNode(atributo)
    }
  }
  return new XMLSerializer().serializeToString(doc)
}

/** Formatos de celda (cellXfs) del libro, en orden. */
export function formatosDeCelda(stylesXml: string): string[] {
  const doc = parsearXml(stylesXml, 'styles')
  const cellXfs = elementos(doc, 'cellXfs')[0]
  return Array.from(cellXfs.children).map((xf) => new XMLSerializer().serializeToString(xf))
}

/** Ruta de la hoja con ese nombre dentro del zip. */
export function rutaDeHoja(partes: Map<string, string>, nombre: string): string {
  const libro = parsearXml(partes.get('xl/workbook.xml') ?? '', 'workbook')
  const hoja = elementos(libro, 'sheet').find((s) => s.getAttribute('name') === nombre)
  const id = hoja?.getAttributeNS(
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'id',
  )
  const rels = parsearXml(partes.get('xl/_rels/workbook.xml.rels') ?? '', 'rels')
  const destino = elementos(rels, 'Relationship')
    .find((r) => r.getAttribute('Id') === id)
    ?.getAttribute('Target')
  if (!destino) throw new Error(`No hay hoja «${nombre}».`)
  return `xl/${destino.replace(/^\/?xl\//, '')}`
}

type ValorExcelJs = ExcelJS.CellValue | undefined

/**
 * Número de una celda leída con exceljs: exceljs entrega como fecha (Date) los números con
 * formato de fecha u hora, y como { formula, result } las fórmulas.
 */
export function numeroDe(valor: ValorExcelJs): number | null {
  if (valor instanceof Date) return valor.getTime() / 86_400_000 + 25_569
  if (typeof valor === 'number') return valor
  if (valor !== null && typeof valor === 'object' && 'result' in valor) {
    return numeroDe(valor.result as ValorExcelJs)
  }
  return null
}

/** Resultado guardado de una celda con fórmula (o el valor si no tiene). */
export function resultadoDe(valor: ValorExcelJs): unknown {
  if (valor !== null && typeof valor === 'object' && 'result' in valor) return valor.result
  return valor
}
