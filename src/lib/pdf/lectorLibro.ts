/**
 * Lectura (solo lectura) de un libro .xlsx ya generado para dibujar sus hojas en PDF (Fase 7.2,
 * ADR-0011): valores guardados de las celdas, estilos, filas y columnas, celdas combinadas,
 * formatos condicionales (también los de Excel 2010, x14), tablas con su estilo e imágenes PNG o
 * JPEG ancladas a celdas. Prototipo: `XP.parseSheet` y la lectura de dibujos de `XP.render`.
 */
import JSZip from 'jszip'
import {
  carpetaDe,
  elementos,
  ErrorDePlantilla,
  NS,
  parsearXml,
  relacionesDe,
  resolverDestino,
  separarReferencia,
} from '@/lib/excel/libroExcel'
import { estiloDeTabla, type EstiloDeTabla } from './estilosDeTabla'
import {
  leerDiferencial,
  leerEstilos,
  leerTema,
  type EstilosLibro,
  type FormatoDiferencial,
} from './estilosLibro'

export type Valor = number | string | boolean | null

export interface CeldaLeida {
  valor: Valor
  estilo: number
}

export interface FilaLeida {
  /** Alto en puntos (null: el alto por defecto de la hoja). */
  alto: number | null
  oculta: boolean
  /** Estilo de la fila (solo si la fila tiene formato propio). */
  estilo: number | null
}

export interface ColumnaLeida {
  desde: number
  hasta: number
  /** Ancho en caracteres, como lo guarda Excel (null: el ancho por defecto). */
  ancho: number | null
  oculta: boolean
  estilo: number | null
}

/** Rango de celdas, filas y columnas desde 1. */
export interface Rango {
  c1: number
  r1: number
  c2: number
  r2: number
}

export interface ReglaCondicional {
  tipo: string
  operador: string | null
  formulas: string[]
  prioridad: number
  detener: boolean
  formato: FormatoDiferencial
}

export interface BloqueCondicional {
  rangos: Rango[]
  reglas: ReglaCondicional[]
}

export interface TablaDeHoja {
  rango: Rango
  nombreDeEstilo: string
  /** null si el estilo no se conoce: la tabla se dibuja solo con el formato de sus celdas. */
  estilo: EstiloDeTabla | null
  filasDeEncabezado: number
  filasDeTotales: number
  franjasDeFilas: boolean
  franjasDeColumnas: boolean
  primeraColumna: boolean
  ultimaColumna: boolean
}

/** Esquina de una imagen: columna y fila desde 0 (como en el dibujo) y desplazamiento en puntos. */
export interface Ancla {
  columna: number
  dx: number
  fila: number
  dy: number
}

export interface ImagenDeHoja {
  ruta: string
  tipo: 'png' | 'jpg'
  datos: Uint8Array
  desde: Ancla
  /** Esquina opuesta; si la imagen tiene tamaño fijo (oneCellAnchor), su ancho y alto. */
  hasta: Ancla | null
  tamano: { ancho: number; alto: number } | null
}

export interface HojaLeida {
  nombre: string
  /** Clave "fila,columna". */
  celdas: Map<string, CeldaLeida>
  filas: Map<number, FilaLeida>
  columnas: ColumnaLeida[]
  altoPorDefecto: number
  /** Ancho por defecto en caracteres (defaultColWidth, o el calculado con baseColWidth). */
  anchoPorDefecto: number
  combinadas: Rango[]
  condicionales: BloqueCondicional[]
  tablas: TablaDeHoja[]
  imagenes: ImagenDeHoja[]
  /** Última fila y columna según <dimension>. */
  dimension: { filas: number; columnas: number }
}

const EMU_POR_PUNTO = 12_700
const NS_DIBUJO = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing'
const NS_COMPATIBILIDAD = 'http://schemas.openxmlformats.org/markup-compatibility/2006'

/** ¿Está dentro de <mc:Choice>? (contenido que requiere una versión de Excel; se usa el de reserva). */
function dentroDeOpcion(el: Element): boolean {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p.localName === 'Choice' && p.namespaceURI === NS_COMPATIBILIDAD) return true
  }
  return false
}

export const claveDeCelda = (fila: number, columna: number): string => `${fila},${columna}`

/** "B10:AF14" → rango; "A1" → rango de una celda. */
export function leerRango(ref: string): Rango {
  const [a, b = a] = ref.replace(/\$/g, '').split(':')
  const inicio = separarReferencia(a)
  const fin = separarReferencia(b)
  return {
    c1: Math.min(inicio.columna, fin.columna),
    r1: Math.min(inicio.fila, fin.fila),
    c2: Math.max(inicio.columna, fin.columna),
    r2: Math.max(inicio.fila, fin.fila),
  }
}

const hijo = (el: Element | undefined, nombre: string): Element | undefined =>
  el ? Array.from(el.children).find((c) => c.localName === nombre) : undefined

/** Texto de un <si> o un <is>: sus <t> (también los de cada tramo <r>), sin la fonética. */
function textoEnriquecido(el: Element): string {
  return elementos(el, 't')
    .filter((t) => t.parentElement?.localName !== 'rPh')
    .map((t) => t.textContent ?? '')
    .join('')
}

function valorDeCelda(c: Element, compartidas: readonly string[]): Valor {
  const tipo = c.getAttribute('t') ?? 'n'
  if (tipo === 'inlineStr') {
    const is = hijo(c, 'is')
    return is ? textoEnriquecido(is) : ''
  }
  const v = hijo(c, 'v')?.textContent
  if (v === undefined || v === null) return null
  switch (tipo) {
    case 's':
      return compartidas[Number(v)] ?? ''
    case 'b':
      return v === '1' || v === 'true'
    case 'str':
    case 'e':
    case 'd':
      return v
    default:
      return v === '' ? null : Number(v)
  }
}

function leerReglas(
  contenedor: Element,
  dxfs: readonly FormatoDiferencial[],
  tema: readonly string[],
): ReglaCondicional[] {
  return Array.from(contenedor.children)
    .filter((r) => r.localName === 'cfRule')
    .map((r) => {
      const dxfPropio = hijo(r, 'dxf')
      const id = r.getAttribute('dxfId')
      return {
        tipo: r.getAttribute('type') ?? '',
        operador: r.getAttribute('operator'),
        formulas: Array.from(r.children)
          .filter((f) => f.localName === 'formula' || f.localName === 'f')
          .map((f) => f.textContent ?? ''),
        prioridad: Number(r.getAttribute('priority') ?? 0),
        detener: r.getAttribute('stopIfTrue') === '1',
        formato: dxfPropio ? leerDiferencial(dxfPropio, tema) : (dxfs[Number(id)] ?? { borde: {} }),
      }
    })
}

/** Ancho por defecto (ECMA-376, 18.3.1.81): baseColWidth + 5 píxeles de margen y cuadrícula. */
const MARGEN_DE_COLUMNA_PX = 5
const ANCHO_DE_DIGITO_PX = 7

/** Un libro .xlsx abierto para leer sus hojas. */
export class LibroLeido {
  readonly estilos: EstilosLibro
  readonly tema: readonly string[]
  private readonly zip: JSZip
  private readonly docEstilos: Document
  private readonly compartidas: string[]
  private readonly libro: Document
  private readonly relsLibro: Document
  private readonly hojas = new Map<string, HojaLeida>()

  private constructor(
    zip: JSZip,
    partes: {
      estilos: Document
      tema: readonly string[]
      compartidas: string[]
      libro: Document
      relsLibro: Document
    },
  ) {
    this.zip = zip
    this.docEstilos = partes.estilos
    this.tema = partes.tema
    this.estilos = leerEstilos(partes.estilos, partes.tema)
    this.compartidas = partes.compartidas
    this.libro = partes.libro
    this.relsLibro = partes.relsLibro
  }

  static async abrir(datos: Uint8Array): Promise<LibroLeido> {
    let zip: JSZip
    try {
      zip = await JSZip.loadAsync(datos)
    } catch {
      throw new ErrorDePlantilla('El libro no es un archivo .xlsx válido.')
    }
    const leer = async (ruta: string): Promise<Document | null> => {
      const archivo = zip.file(ruta)
      return archivo ? parsearXml(await archivo.async('string'), ruta) : null
    }
    const libro = await leer('xl/workbook.xml')
    const relsLibro = await leer('xl/_rels/workbook.xml.rels')
    const estilos = await leer('xl/styles.xml')
    if (!libro || !relsLibro || !estilos) {
      throw new ErrorDePlantilla('Al libro le faltan partes (workbook, relaciones o estilos).')
    }
    const docCompartidas = await leer('xl/sharedStrings.xml')
    const compartidas = docCompartidas ? elementos(docCompartidas, 'si').map(textoEnriquecido) : []
    return new LibroLeido(zip, {
      estilos,
      tema: leerTema(await leer('xl/theme/theme1.xml')),
      compartidas,
      libro,
      relsLibro,
    })
  }

  nombresDeHojas(): string[] {
    return elementos(this.libro, 'sheet').map((s) => s.getAttribute('name') ?? '')
  }

  private rutaDeHoja(nombre: string): string {
    const hoja = elementos(this.libro, 'sheet').find((s) => s.getAttribute('name') === nombre)
    if (!hoja) throw new ErrorDePlantilla(`El libro no tiene la hoja «${nombre}».`)
    const id = hoja.getAttributeNS(NS.relacionesDoc, 'id')
    const destino = elementos(this.relsLibro, 'Relationship')
      .find((r) => r.getAttribute('Id') === id)
      ?.getAttribute('Target')
    if (!destino) throw new ErrorDePlantilla(`No se encontró el archivo de la hoja «${nombre}».`)
    return resolverDestino('xl/', destino)
  }

  private async documento(ruta: string): Promise<Document | null> {
    const archivo = this.zip.file(ruta)
    return archivo ? parsearXml(await archivo.async('string'), ruta) : null
  }

  /** Relaciones de una parte: id → { tipo, ruta }. */
  private async relaciones(ruta: string): Promise<Map<string, { tipo: string; ruta: string }>> {
    const rels = await this.documento(relacionesDe(ruta))
    const mapa = new Map<string, { tipo: string; ruta: string }>()
    if (!rels) return mapa
    for (const r of elementos(rels, 'Relationship')) {
      if (r.getAttribute('TargetMode') === 'External') continue
      mapa.set(r.getAttribute('Id') ?? '', {
        tipo: r.getAttribute('Type') ?? '',
        ruta: resolverDestino(carpetaDe(ruta), r.getAttribute('Target') ?? ''),
      })
    }
    return mapa
  }

  async hoja(nombre: string): Promise<HojaLeida> {
    const ya = this.hojas.get(nombre)
    if (ya) return ya
    const ruta = this.rutaDeHoja(nombre)
    const doc = await this.documento(ruta)
    if (!doc) throw new ErrorDePlantilla(`Falta el archivo de la hoja «${nombre}».`)
    const rels = await this.relaciones(ruta)

    const formato = elementos(doc, 'sheetFormatPr')[0]
    const base = Number(formato?.getAttribute('baseColWidth') ?? 8)
    const anchoPorDefecto = formato?.getAttribute('defaultColWidth')
      ? Number(formato.getAttribute('defaultColWidth'))
      : base + MARGEN_DE_COLUMNA_PX / ANCHO_DE_DIGITO_PX
    const altoPorDefecto = Number(formato?.getAttribute('defaultRowHeight') ?? 15)

    const celdas = new Map<string, CeldaLeida>()
    const filas = new Map<number, FilaLeida>()
    for (const fila of elementos(doc, 'row')) {
      const r = Number(fila.getAttribute('r'))
      filas.set(r, {
        alto: fila.getAttribute('ht') !== null ? Number(fila.getAttribute('ht')) : null,
        oculta: fila.getAttribute('hidden') === '1',
        estilo:
          fila.getAttribute('customFormat') === '1' ? Number(fila.getAttribute('s') ?? 0) : null,
      })
      for (const c of Array.from(fila.children).filter((x) => x.localName === 'c')) {
        const { columna } = separarReferencia(c.getAttribute('r') ?? '')
        celdas.set(claveDeCelda(r, columna), {
          valor: valorDeCelda(c, this.compartidas),
          estilo: Number(c.getAttribute('s') ?? 0),
        })
      }
    }

    const columnas: ColumnaLeida[] = elementos(doc, 'col').map((col) => ({
      desde: Number(col.getAttribute('min')),
      hasta: Number(col.getAttribute('max')),
      ancho: col.getAttribute('width') !== null ? Number(col.getAttribute('width')) : null,
      oculta: col.getAttribute('hidden') === '1',
      estilo: col.getAttribute('style') !== null ? Number(col.getAttribute('style')) : null,
    }))

    const combinadas = elementos(doc, 'mergeCell').map((m) =>
      leerRango(m.getAttribute('ref') ?? ''),
    )

    const dxfs = this.estilos.diferenciales
    const condicionales: BloqueCondicional[] = []
    for (const bloque of elementos(doc, 'conditionalFormatting')) {
      // Los de Excel 2010 (x14) traen el rango en <xm:sqref> y el formato dentro de la regla.
      const sqref =
        bloque.getAttribute('sqref') ??
        Array.from(bloque.children).find((c) => c.localName === 'sqref')?.textContent ??
        ''
      if (!sqref.trim()) continue
      condicionales.push({
        rangos: sqref.trim().split(/\s+/).map(leerRango),
        reglas: leerReglas(bloque, dxfs, this.tema),
      })
    }

    const tablas: TablaDeHoja[] = []
    const imagenes: ImagenDeHoja[] = []
    for (const rel of rels.values()) {
      if (rel.tipo.endsWith('/table')) {
        const tabla = (await this.documento(rel.ruta))?.documentElement
        if (tabla) tablas.push(this.leerTabla(tabla))
      }
    }
    for (const dibujo of elementos(doc, 'drawing')) {
      const rel = rels.get(dibujo.getAttributeNS(NS.relacionesDoc, 'id') ?? '')
      if (rel) imagenes.push(...(await this.leerImagenes(rel.ruta)))
    }

    const dimension = elementos(doc, 'dimension')[0]?.getAttribute('ref')
    const rangoDimension = dimension ? leerRango(dimension) : { c2: 1, r2: 1 }
    const hoja: HojaLeida = {
      nombre,
      celdas,
      filas,
      columnas,
      altoPorDefecto,
      anchoPorDefecto,
      combinadas,
      condicionales,
      tablas,
      imagenes,
      dimension: { filas: rangoDimension.r2, columnas: rangoDimension.c2 },
    }
    this.hojas.set(nombre, hoja)
    return hoja
  }

  private leerTabla(tabla: Element): TablaDeHoja {
    const info = hijo(tabla, 'tableStyleInfo')
    const nombreDeEstilo = info?.getAttribute('name') ?? ''
    const si = (atributo: string) => info?.getAttribute(atributo) === '1'
    return {
      rango: leerRango(tabla.getAttribute('ref') ?? 'A1'),
      nombreDeEstilo,
      estilo: nombreDeEstilo
        ? estiloDeTabla(nombreDeEstilo, this.tema, this.docEstilos, this.estilos.diferenciales)
        : null,
      filasDeEncabezado: Number(tabla.getAttribute('headerRowCount') ?? 1),
      filasDeTotales: Number(tabla.getAttribute('totalsRowCount') ?? 0),
      franjasDeFilas: si('showRowStripes'),
      franjasDeColumnas: si('showColumnStripes'),
      primeraColumna: si('showFirstColumn'),
      ultimaColumna: si('showLastColumn'),
    }
  }

  private async leerImagenes(rutaDibujo: string): Promise<ImagenDeHoja[]> {
    const doc = await this.documento(rutaDibujo)
    if (!doc) return []
    const rels = await this.relaciones(rutaDibujo)
    const ancla = (el: Element | undefined): Ancla | null => {
      if (!el) return null
      const n = (nombre: string) => Number(hijo(el, nombre)?.textContent ?? 0)
      return {
        columna: n('col'),
        dx: n('colOff') / EMU_POR_PUNTO,
        fila: n('row'),
        dy: n('rowOff') / EMU_POR_PUNTO,
      }
    }
    const imagenes: ImagenDeHoja[] = []
    const anclas = Array.from(doc.getElementsByTagNameNS(NS_DIBUJO, '*')).filter(
      (el) => el.localName === 'twoCellAnchor' || el.localName === 'oneCellAnchor',
    )
    for (const a of anclas) {
      // Solo las imágenes (<xdr:pic>); dentro de un contenido alternativo, la de reserva.
      const pic = Array.from(a.getElementsByTagNameNS(NS_DIBUJO, 'pic')).find(
        (p) => !dentroDeOpcion(p),
      )
      const blip = pic ? elementos(pic, 'blip')[0] : undefined
      const rel = rels.get(blip?.getAttributeNS(NS.relacionesDoc, 'embed') ?? '')
      if (!rel) continue
      const tipo = /\.png$/i.test(rel.ruta) ? 'png' : /\.jpe?g$/i.test(rel.ruta) ? 'jpg' : null
      const archivo = this.zip.file(rel.ruta)
      const desde = ancla(hijo(a, 'from'))
      if (!tipo || !archivo || !desde) continue
      const ext = hijo(a, 'ext')
      imagenes.push({
        ruta: rel.ruta,
        tipo,
        datos: await archivo.async('uint8array'),
        desde,
        hasta: ancla(hijo(a, 'to')),
        tamano: ext
          ? {
              ancho: Number(ext.getAttribute('cx') ?? 0) / EMU_POR_PUNTO,
              alto: Number(ext.getAttribute('cy') ?? 0) / EMU_POR_PUNTO,
            }
          : null,
      })
    }
    return imagenes
  }

  /** Valores de un rango de otra hoja (para MATCH en el formato condicional). */
  async valoresDeRango(nombreHoja: string, rango: Rango): Promise<Valor[]> {
    const hoja = await this.hoja(nombreHoja)
    const valores: Valor[] = []
    for (let r = rango.r1; r <= rango.r2; r++) {
      for (let c = rango.c1; c <= rango.c2; c++) {
        valores.push(hoja.celdas.get(claveDeCelda(r, c))?.valor ?? null)
      }
    }
    return valores
  }
}
