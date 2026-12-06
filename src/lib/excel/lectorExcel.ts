/**
 * Lectura de libros .xlsx para importar los Excel anteriores de la compañía (Fase 8.2,
 * ADR-0014). Sin dependencias nuevas: el archivo se abre con JSZip y cada parte XML se lee con
 * DOMParser (como el resto de `src/lib/excel`). Devuelve las hojas como cuadrículas de valores:
 * texto (cadenas compartidas y en línea), números (fechas y horas llegan como número de serie),
 * booleanos y vacío. De las fórmulas se toma el último valor calculado que guardó Excel.
 *
 * Es una lectura: no ejecuta macros, no sigue vínculos externos y no modifica el archivo.
 */
import JSZip from 'jszip'
import type { HojaLeida, ValorLeido } from '@/domain/importacionLectura'
import {
  carpetaDe,
  ErrorDePlantilla,
  elementos,
  NS,
  parsearXml,
  relacionesDe,
  resolverDestino,
  separarReferencia,
} from './libroExcel'

/** El archivo no se puede leer como un libro de Excel (.xlsx). */
export class ErrorDeLectura extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'ErrorDeLectura'
  }
}

/** Límites para que un archivo mal hecho no llene la memoria. */
const MAXIMO_DE_FILAS = 20_000
const MAXIMO_DE_COLUMNAS = 100

const RUTA_DEL_LIBRO = 'xl/workbook.xml'
const RUTA_DE_CADENAS = 'xl/sharedStrings.xml'

async function textoDe(zip: JSZip, ruta: string): Promise<string | null> {
  const parte = zip.file(ruta)
  return parte === null ? null : parte.async('string')
}

/** Texto de un <si> o <is>: todos sus <t>, menos los de la lectura fonética (<rPh>). */
function textoDeCadena(el: Element): string {
  return elementos(el, 't')
    .filter((t) => t.parentElement?.localName !== 'rPh')
    .map((t) => t.textContent ?? '')
    .join('')
}

async function cadenasCompartidas(zip: JSZip): Promise<string[]> {
  const xml = await textoDe(zip, RUTA_DE_CADENAS)
  if (xml === null) return []
  return elementos(parsearXml(xml, RUTA_DE_CADENAS), 'si').map(textoDeCadena)
}

/** Nombre y ruta de cada hoja, en el orden del libro. */
async function hojasDelLibro(zip: JSZip): Promise<{ nombre: string; ruta: string }[]> {
  const xml = await textoDe(zip, RUTA_DEL_LIBRO)
  if (xml === null) throw new ErrorDeLectura('El archivo no es un libro de Excel (.xlsx).')
  const relaciones = await textoDe(zip, relacionesDe(RUTA_DEL_LIBRO))
  const destinos = new Map(
    relaciones === null
      ? []
      : elementos(parsearXml(relaciones, relacionesDe(RUTA_DEL_LIBRO)), 'Relationship').map(
          (r) => [r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? ''] as const,
        ),
  )
  return elementos(parsearXml(xml, RUTA_DEL_LIBRO), 'sheet').flatMap((hoja) => {
    const destino = destinos.get(hoja.getAttributeNS(NS.relacionesDoc, 'id') ?? '')
    return destino === undefined
      ? []
      : [
          {
            nombre: hoja.getAttribute('name') ?? '',
            ruta: resolverDestino(carpetaDe(RUTA_DEL_LIBRO), destino),
          },
        ]
  })
}

function valorDeCelda(celda: Element, cadenas: readonly string[]): ValorLeido {
  const tipo = celda.getAttribute('t')
  if (tipo === 'inlineStr') {
    const enLinea = elementos(celda, 'is')[0]
    return enLinea === undefined ? null : textoDeCadena(enLinea)
  }
  const texto = elementos(celda, 'v')[0]?.textContent ?? null
  if (texto === null) return null
  if (tipo === 's') return cadenas[Number(texto)] ?? null
  if (tipo === 'str' || tipo === 'd') return texto
  if (tipo === 'b') return texto === '1'
  if (tipo === 'e') return null
  const numero = Number(texto)
  return Number.isFinite(numero) ? numero : null
}

function leerHoja(xml: string, ruta: string, cadenas: readonly string[]): ValorLeido[][] {
  const filas: ValorLeido[][] = []
  for (const celda of elementos(parsearXml(xml, ruta), 'c')) {
    const referencia = celda.getAttribute('r')
    if (referencia === null) continue
    const { columna, fila } = separarReferencia(referencia)
    if (fila > MAXIMO_DE_FILAS || columna > MAXIMO_DE_COLUMNAS) continue
    const valor = valorDeCelda(celda, cadenas)
    if (valor === null) continue
    while (filas.length < fila) filas.push([])
    const destino = filas[fila - 1]
    while (destino.length < columna) destino.push(null)
    destino[columna - 1] = valor
  }
  return filas
}

/** Lee todas las hojas de un libro .xlsx. Lanza `ErrorDeLectura` si el archivo no sirve. */
export async function leerLibro(datos: ArrayBuffer | Uint8Array): Promise<HojaLeida[]> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(datos)
  } catch {
    throw new ErrorDeLectura('El archivo no es un libro de Excel (.xlsx) válido.')
  }
  try {
    const cadenas = await cadenasCompartidas(zip)
    const hojas: HojaLeida[] = []
    for (const { nombre, ruta } of await hojasDelLibro(zip)) {
      const xml = await textoDe(zip, ruta)
      if (xml === null) continue
      hojas.push({ nombre, filas: leerHoja(xml, ruta, cadenas) })
    }
    return hojas
  } catch (error) {
    if (error instanceof ErrorDeLectura) throw error
    if (error instanceof ErrorDePlantilla) {
      throw new ErrorDeLectura('El archivo tiene partes dañadas y no se pudo leer.')
    }
    throw error
  }
}
