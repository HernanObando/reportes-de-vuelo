/**
 * Edición de libros .xlsx sobre la plantilla original (Fase 7.1, ADR-0010). El archivo se abre
 * con JSZip y cada parte XML se edita con DOMParser: solo se cambian los valores de las celdas
 * y lo mínimo para que el libro siga siendo válido (rango de las tablas, dimensión de la hoja,
 * recálculo al abrir). Estilos, colores, fuentes, fórmulas, imágenes y formatos condicionales
 * de la plantilla no se tocan. Referencia del prototipo: bloque XL (`pSheet`, `put`, `putF`,
 * `setV`, `finishZip`) de docs/legacy/reportes_vuelo.html.
 */
import JSZip from 'jszip'

export const NS = {
  principal: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  relacionesDoc: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  relacionesPaquete: 'http://schemas.openxmlformats.org/package/2006/relationships',
  tipos: 'http://schemas.openxmlformats.org/package/2006/content-types',
  xml: 'http://www.w3.org/XML/1998/namespace',
} as const

const TIPO_HOJA = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml'
const RELACION_HOJA = `${NS.relacionesDoc}/worksheet`
const TIPO_DIBUJO = 'application/vnd.openxmlformats-officedocument.drawing+xml'
const RELACION_DIBUJO = `${NS.relacionesDoc}/drawing`
const RELACION_IMAGEN = `${NS.relacionesDoc}/image`
const NS_DIBUJO = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing'
const NS_DRAWINGML = 'http://schemas.openxmlformats.org/drawingml/2006/main'
const EMU_POR_PUNTO = 12_700
/** Las partes nuevas no agregan entradas de carpeta al zip (la plantilla no las tiene). */
const SIN_CARPETAS = { createFolders: false }
const DECLARACION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n'

/** La plantilla no tiene lo que se espera (hoja, parte o XML válido). */
export class ErrorDePlantilla extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'ErrorDePlantilla'
  }
}

export function parsearXml(texto: string, ruta: string): Document {
  const doc = new DOMParser().parseFromString(texto, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new ErrorDePlantilla(`El XML de ${ruta} no es válido.`)
  }
  return doc
}

function serializarXml(doc: Document): string {
  const texto = new XMLSerializer().serializeToString(doc)
  return texto.startsWith('<?xml') ? texto : DECLARACION + texto
}

/** Texto seguro para un atributo XML escrito a mano. */
const escaparAtributo = (texto: string): string =>
  texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

/** Elementos descendientes con ese nombre local (sin importar el espacio de nombres). */
export function elementos(raiz: Document | Element, nombre: string): Element[] {
  return Array.from(raiz.getElementsByTagNameNS('*', nombre))
}

const hijos = (el: Element, nombre: string): Element[] =>
  Array.from(el.children).filter((c) => c.localName === nombre)

/** Cambia las referencias estructuradas a una tabla ("Tabla24[…]") por otro nombre. */
function renombrarTabla(formula: string, anterior: string, nuevo: string): string {
  const escapado = anterior.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return formula.replace(new RegExp(`(?<![A-Za-z0-9_.])${escapado}\\[`, 'g'), `${nuevo}[`)
}

/** Quita los ids de revisión (xr:uid, xr3:uid; opcionales) para que una copia no los repita. */
function quitarIdsDeRevision(doc: Document): void {
  for (const el of elementos(doc, '*')) {
    for (const atributo of Array.from(el.attributes)) {
      if (atributo.localName === 'uid' && atributo.prefix !== null) el.removeAttributeNode(atributo)
    }
  }
}

// --- Referencias de celda -----------------------------------------------------------------

/** 1 → "A", 27 → "AA". */
export function letraDeColumna(numero: number): string {
  let letras = ''
  for (let n = numero; n > 0; n = Math.floor((n - 1) / 26)) {
    letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras
  }
  return letras
}

/** "A" → 1, "AA" → 27. */
export function numeroDeColumna(letras: string): number {
  return [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0)
}

export function separarReferencia(ref: string): { columna: number; fila: number } {
  const m = /^([A-Z]+)(\d+)$/.exec(ref)
  if (!m) throw new RangeError(`Referencia de celda inválida: "${ref}".`)
  return { columna: numeroDeColumna(m[1]), fila: Number(m[2]) }
}

/** Cambia la última fila de un rango "A11:R166" → "A11:R<fila>". */
function rangoHastaFila(rango: string, fila: number): string {
  const [inicio, fin = inicio] = rango.split(':')
  const columnaFin = /^[A-Z]+/.exec(fin)?.[0] ?? 'A'
  return `${inicio}:${columnaFin}${fila}`
}

// --- Rutas de las partes ------------------------------------------------------------------

export const carpetaDe = (ruta: string): string => ruta.slice(0, ruta.lastIndexOf('/') + 1)
const archivoDe = (ruta: string): string => ruta.slice(ruta.lastIndexOf('/') + 1)
export const relacionesDe = (ruta: string): string =>
  `${carpetaDe(ruta)}_rels/${archivoDe(ruta)}.rels`

/** Ruta dentro del zip del destino de una relación ("../tables/table1.xml" desde una hoja). */
export function resolverDestino(carpeta: string, destino: string): string {
  if (destino.startsWith('/')) return destino.slice(1)
  const partes = carpeta.split('/').filter(Boolean)
  for (const p of destino.split('/')) {
    if (p === '..') partes.pop()
    else if (p !== '.') partes.push(p)
  }
  return partes.join('/')
}

// --- Estilos ------------------------------------------------------------------------------

/**
 * Estilos del libro (xl/styles.xml). Nunca cambia un estilo existente: agrega variantes
 * (copias de un formato de celda con otro formato de número, relleno, color de letra o ajuste)
 * al final.
 */
export class EstilosExcel {
  private readonly variantes = new Map<string, number>()
  private readonly fuentes = new Map<string, number>()
  private readonly doc: Document

  constructor(doc: Document) {
    this.doc = doc
  }

  private contenedor(nombre: string): Element {
    const el = elementos(this.doc, nombre)[0]
    if (!el) throw new ErrorDePlantilla(`styles.xml no tiene <${nombre}>.`)
    return el
  }

  private static contar(contenedor: Element, hijo: string): number {
    const total = hijos(contenedor, hijo).length
    contenedor.setAttribute('count', String(total))
    return total
  }

  /** Id del formato de número con ese código; lo agrega si no existe. */
  formatoDeNumero(codigo: string): number {
    const existente = elementos(this.doc, 'numFmt').find(
      (n) => n.getAttribute('formatCode') === codigo,
    )
    if (existente) return Number(existente.getAttribute('numFmtId'))
    let numFmts = elementos(this.doc, 'numFmts')[0]
    if (!numFmts) {
      numFmts = this.doc.createElementNS(NS.principal, 'numFmts')
      this.doc.documentElement.insertBefore(numFmts, this.doc.documentElement.firstElementChild)
    }
    const ids = elementos(this.doc, 'numFmt').map((n) => Number(n.getAttribute('numFmtId')))
    const id = Math.max(163, ...ids) + 1
    const nuevo = this.doc.createElementNS(NS.principal, 'numFmt')
    nuevo.setAttribute('numFmtId', String(id))
    nuevo.setAttribute('formatCode', codigo)
    numFmts.appendChild(nuevo)
    EstilosExcel.contar(numFmts, 'numFmt')
    return id
  }

  /** Índice del relleno sólido de ese color ARGB ("FF00B050"); lo agrega si no existe. */
  relleno(argb: string): number {
    const fills = this.contenedor('fills')
    const lista = hijos(fills, 'fill')
    const existente = lista.findIndex((f) => {
      const patron = hijos(f, 'patternFill')[0]
      const color = patron && hijos(patron, 'fgColor')[0]
      return patron?.getAttribute('patternType') === 'solid' && color?.getAttribute('rgb') === argb
    })
    if (existente >= 0) return existente
    const fill = this.doc.createElementNS(NS.principal, 'fill')
    const patron = this.doc.createElementNS(NS.principal, 'patternFill')
    patron.setAttribute('patternType', 'solid')
    const fg = this.doc.createElementNS(NS.principal, 'fgColor')
    fg.setAttribute('rgb', argb)
    const bg = this.doc.createElementNS(NS.principal, 'bgColor')
    bg.setAttribute('indexed', '64')
    patron.append(fg, bg)
    fill.appendChild(patron)
    fills.appendChild(fill)
    return EstilosExcel.contar(fills, 'fill') - 1
  }

  private formatoDeCelda(xf: number): Element {
    const original = hijos(this.contenedor('cellXfs'), 'xf')[xf]
    if (!original) throw new ErrorDePlantilla(`styles.xml no tiene el formato de celda ${xf}.`)
    return original
  }

  /** Índice del relleno del formato de celda `xf` (0 = sin relleno). */
  rellenoDe(xf: number): number {
    return Number(this.formatoDeCelda(xf).getAttribute('fillId') ?? '0')
  }

  /** Copia de la fuente `fontId` con otro color de letra ARGB (se agrega al final). */
  private fuenteConColor(fontId: number, argb: string): number {
    const clave = `${fontId}|${argb}`
    const ya = this.fuentes.get(clave)
    if (ya !== undefined) return ya
    const fonts = this.contenedor('fonts')
    const original = hijos(fonts, 'font')[fontId]
    if (!original) throw new ErrorDePlantilla(`styles.xml no tiene la fuente ${fontId}.`)
    const copia = original.cloneNode(true) as Element
    for (const c of hijos(copia, 'color')) copia.removeChild(c)
    const color = this.doc.createElementNS(NS.principal, 'color')
    color.setAttribute('rgb', argb)
    // El color va después del tamaño y antes del nombre de la fuente.
    const despues = Array.from(copia.children).find((c) =>
      ['name', 'family', 'charset', 'scheme'].includes(c.localName),
    )
    copia.insertBefore(color, despues ?? null)
    fonts.appendChild(copia)
    const indice = EstilosExcel.contar(fonts, 'font') - 1
    this.fuentes.set(clave, indice)
    return indice
  }

  /** Color ARGB de la letra del formato de celda `xf` (null: automático o de tema). */
  colorDeLetra(xf: number): string | null {
    const fontId = Number(this.formatoDeCelda(xf).getAttribute('fontId') ?? '0')
    const fuente = hijos(this.contenedor('fonts'), 'font')[fontId]
    const color = fuente && hijos(fuente, 'color')[0]
    return color?.getAttribute('rgb')?.toUpperCase() ?? null
  }

  /**
   * Formato de celda igual a `xf` (mismo borde, relleno, alineación, número y fuente) salvo el
   * color de la letra, que cumple `colorBuscado`. Primero busca uno que ya esté en la plantilla
   * (el de índice menor); si no hay, agrega una variante con `colorNuevo` (ARGB).
   */
  gemeloConColor(xf: number, colorBuscado: (argb: string | null) => boolean, colorNuevo: string) {
    const formatos = hijos(this.contenedor('cellXfs'), 'xf')
    const fuentes = hijos(this.contenedor('fonts'), 'font')
    const serializar = (el: Element) => new XMLSerializer().serializeToString(el)
    const sinFuente = (el: Element) => {
      const copia = el.cloneNode(true) as Element
      copia.removeAttribute('fontId')
      return serializar(copia)
    }
    const fuenteSinColor = (fontId: number) => {
      const copia = fuentes[fontId]?.cloneNode(true) as Element | undefined
      if (!copia) return ''
      for (const c of hijos(copia, 'color')) copia.removeChild(c)
      return serializar(copia)
    }
    const original = this.formatoDeCelda(xf)
    const clave = sinFuente(original)
    const fuente = fuenteSinColor(Number(original.getAttribute('fontId') ?? '0'))
    const gemelo = formatos.findIndex(
      (f, i) =>
        i !== xf &&
        sinFuente(f) === clave &&
        fuenteSinColor(Number(f.getAttribute('fontId') ?? '0')) === fuente &&
        colorBuscado(this.colorDeLetra(i)),
    )
    return gemelo >= 0 ? gemelo : this.variante(xf, { colorDeLetra: colorNuevo })
  }

  /**
   * Copia del formato de celda `xf` (se reutiliza) con otro formato de número, relleno o color
   * de letra, con «Reducir hasta ajustar» (el texto se achica solo si no cabe en la casilla) o con
   * «Ajustar texto» (el texto pasa a varias líneas dentro de la celda).
   */
  variante(
    xf: number,
    cambios: {
      numFmtId?: number
      fillId?: number
      colorDeLetra?: string
      ajustar?: boolean
      ajusteDeTexto?: boolean
    },
  ): number {
    const clave = [
      xf,
      cambios.numFmtId ?? '',
      cambios.fillId ?? '',
      cambios.colorDeLetra ?? '',
      cambios.ajustar ? 'ajustar' : '',
      cambios.ajusteDeTexto ? 'ajusteDeTexto' : '',
    ].join('|')
    const ya = this.variantes.get(clave)
    if (ya !== undefined) return ya
    const copia = this.formatoDeCelda(xf).cloneNode(true) as Element
    if (cambios.numFmtId !== undefined) {
      copia.setAttribute('numFmtId', String(cambios.numFmtId))
      copia.setAttribute('applyNumberFormat', '1')
    }
    if (cambios.fillId !== undefined) {
      copia.setAttribute('fillId', String(cambios.fillId))
      copia.setAttribute('applyFill', '1')
    }
    if (cambios.colorDeLetra !== undefined) {
      const fontId = Number(copia.getAttribute('fontId') ?? '0')
      copia.setAttribute('fontId', String(this.fuenteConColor(fontId, cambios.colorDeLetra)))
      copia.setAttribute('applyFont', '1')
    }
    if (cambios.ajustar || cambios.ajusteDeTexto) {
      let alineacion = hijos(copia, 'alignment')[0]
      if (!alineacion) {
        alineacion = this.doc.createElementNS(NS.principal, 'alignment')
        copia.insertBefore(alineacion, copia.firstElementChild)
      }
      if (cambios.ajustar) alineacion.setAttribute('shrinkToFit', '1')
      if (cambios.ajusteDeTexto) alineacion.setAttribute('wrapText', '1')
      copia.setAttribute('applyAlignment', '1')
    }
    const cellXfs = this.contenedor('cellXfs')
    cellXfs.appendChild(copia)
    const indice = EstilosExcel.contar(cellXfs, 'xf') - 1
    this.variantes.set(clave, indice)
    return indice
  }
}

// --- Hoja ---------------------------------------------------------------------------------

/**
 * Una hoja del libro. Escribe valores conservando el estilo de cada celda (salvo que se pida
 * otro). Los textos van como cadenas en línea (`inlineStr`), como en el prototipo.
 */
export class HojaExcel {
  private readonly sheetData: Element
  readonly doc: Document
  readonly ruta: string

  constructor(doc: Document, ruta: string) {
    this.doc = doc
    this.ruta = ruta
    const datos = elementos(doc, 'sheetData')[0]
    if (!datos) throw new ErrorDePlantilla(`La hoja ${ruta} no tiene <sheetData>.`)
    this.sheetData = datos
  }

  private filas(): Element[] {
    return hijos(this.sheetData, 'row')
  }

  private fila(numero: number, crear: boolean, modelo?: Element): Element | null {
    let siguiente: Element | null = null
    for (const f of this.filas()) {
      const r = Number(f.getAttribute('r'))
      if (r === numero) return f
      if (r > numero) {
        siguiente = f
        break
      }
    }
    if (!crear) return null
    const nueva = modelo
      ? (modelo.cloneNode(false) as Element)
      : this.doc.createElementNS(NS.principal, 'row')
    nueva.setAttribute('r', String(numero))
    this.sheetData.insertBefore(nueva, siguiente)
    return nueva
  }

  private celda(ref: string, crear: boolean): Element | null {
    const { columna, fila: numeroFila } = separarReferencia(ref)
    const fila = this.fila(numeroFila, crear)
    if (!fila) return null
    let siguiente: Element | null = null
    for (const c of hijos(fila, 'c')) {
      const col = separarReferencia(c.getAttribute('r') ?? '').columna
      if (col === columna) return c
      if (col > columna) {
        siguiente = c
        break
      }
    }
    if (!crear) return null
    const nueva = this.doc.createElementNS(NS.principal, 'c')
    nueva.setAttribute('r', ref)
    fila.insertBefore(nueva, siguiente)
    return nueva
  }

  /** ¿La celda está en la hoja (con valor o solo con formato)? */
  existe(ref: string): boolean {
    return this.celda(ref, false) !== null
  }

  /** Índice del formato de celda (atributo s), o null si no tiene. */
  estilo(ref: string): number | null {
    const s = this.celda(ref, false)?.getAttribute('s')
    return s == null ? null : Number(s)
  }

  /** Fórmula de la celda (sin "="), o null. */
  formula(ref: string): string | null {
    const c = this.celda(ref, false)
    const f = c && hijos(c, 'f')[0]
    return f?.textContent ?? null
  }

  private preparar(ref: string, estilo: number | null | undefined, conservarFormula: boolean) {
    const c = this.celda(ref, true) as Element
    for (const hijo of Array.from(c.children)) {
      if (!(conservarFormula && hijo.localName === 'f')) c.removeChild(hijo)
    }
    c.removeAttribute('t')
    if (estilo === null) c.removeAttribute('s')
    else if (estilo !== undefined) c.setAttribute('s', String(estilo))
    return c
  }

  private agregar(c: Element, nombre: string, texto: string): Element {
    const el = this.doc.createElementNS(NS.principal, nombre)
    el.textContent = texto
    c.appendChild(el)
    return el
  }

  /** Número en la celda (quita la fórmula si tenía). `estilo` cambia el formato de celda. */
  numero(ref: string, valor: number, estilo?: number | null): void {
    const c = this.preparar(ref, estilo, false)
    this.agregar(c, 'v', String(valor))
  }

  /** Texto en la celda (quita la fórmula si tenía). */
  texto(ref: string, valor: string, estilo?: number | null): void {
    if (valor === '') {
      this.vaciar(ref, estilo)
      return
    }
    const c = this.preparar(ref, estilo, false)
    c.setAttribute('t', 'inlineStr')
    const is = this.doc.createElementNS(NS.principal, 'is')
    const t = this.agregar(is, 't', valor)
    t.setAttributeNS(NS.xml, 'xml:space', 'preserve')
    c.appendChild(is)
  }

  /** Número o texto según el tipo; null o "" vacía la celda. */
  valor(ref: string, valor: number | string | null, estilo?: number | null): void {
    if (typeof valor === 'number') this.numero(ref, valor, estilo)
    else this.texto(ref, valor ?? '', estilo)
  }

  /**
   * Deja la celda sin valor ni fórmula, con su estilo. Si no existe solo se crea cuando se
   * pide un estilo (para las filas nuevas de una tabla).
   */
  vaciar(ref: string, estilo?: number | null): void {
    if (estilo === undefined && !this.celda(ref, false)) return
    this.preparar(ref, estilo, false)
  }

  /** Fórmula con su último valor calculado (Excel la recalcula al abrir). */
  formulaConValor(
    ref: string,
    formula: string,
    valor: number | string,
    estilo?: number | null,
  ): void {
    const c = this.preparar(ref, estilo, false)
    this.agregar(c, 'f', formula)
    if (typeof valor === 'string') c.setAttribute('t', 'str')
    this.agregar(c, 'v', String(valor))
  }

  /**
   * Cambia solo el valor guardado de una celda con fórmula, conservando la fórmula (también
   * las compartidas). Si la celda no tiene fórmula, escribe el valor.
   */
  valorCalculado(ref: string, valor: number | string, estilo?: number | null): void {
    // Una fórmula compartida dependiente es <f t="shared" si="…"/>: su texto es "".
    if (this.formula(ref) === null) {
      this.valor(ref, valor, estilo)
      return
    }
    const c = this.preparar(ref, estilo, true)
    if (typeof valor === 'string') c.setAttribute('t', 'str')
    this.agregar(c, 'v', String(valor))
  }

  /**
   * Cambia el texto de las fórmulas del formato condicional de la hoja (las normales y las de
   * Excel 2010, `x14`). Devuelve cuántas cambiaron.
   */
  cambiarFormulasCondicionales(cambio: (formula: string) => string): number {
    let cambiadas = 0
    // <x14:conditionalFormatting> tiene el mismo nombre local: también entra.
    for (const bloque of elementos(this.doc, 'conditionalFormatting')) {
      for (const f of [...elementos(bloque, 'formula'), ...elementos(bloque, 'f')]) {
        const antes = f.textContent ?? ''
        const despues = cambio(antes)
        if (despues !== antes) {
          f.textContent = despues
          cambiadas++
        }
      }
    }
    return cambiadas
  }

  /** Formato de celda de cada columna de una fila (para copiarlo a las filas nuevas). */
  estilosDeFila(numero: number): Map<number, number | null> {
    const estilos = new Map<number, number | null>()
    const fila = this.fila(numero, false)
    for (const c of fila ? hijos(fila, 'c') : []) {
      const s = c.getAttribute('s')
      estilos.set(
        separarReferencia(c.getAttribute('r') ?? '').columna,
        s == null ? null : Number(s),
      )
    }
    return estilos
  }

  /**
   * Copia de la fila (sin celdas) para crear filas nuevas con su alto y atributos, siempre
   * visible: la plantilla puede traer la fila oculta por un filtro guardado (la hoja HK-5429
   * de CONTROL oculta 83 filas con el filtro Piloto = ANDRES HERNANDEZ), y las filas nuevas
   * heredarían ese `hidden`.
   */
  modeloDeFila(numero: number): Element | undefined {
    const modelo = this.fila(numero, false)?.cloneNode(false) as Element | undefined
    modelo?.removeAttribute('hidden')
    return modelo
  }

  /** Crea la fila (vacía) con los atributos del modelo, si aún no existe. */
  crearFila(numero: number, modelo?: Element): void {
    this.fila(numero, true, modelo)
  }

  /** Borra las filas desde `numero` hasta el final. */
  borrarFilasDesde(numero: number): void {
    for (const f of this.filas()) {
      if (Number(f.getAttribute('r')) >= numero) this.sheetData.removeChild(f)
    }
  }

  /**
   * Borra las celdas de las columnas 1..`hastaColumna` desde la fila `desdeFila` (deja las
   * demás columnas) y quita las filas que quedan vacías.
   */
  borrarColumnasDesdeFila(desdeFila: number, hastaColumna: number): void {
    for (const f of this.filas()) {
      if (Number(f.getAttribute('r')) < desdeFila) continue
      for (const c of hijos(f, 'c')) {
        if (separarReferencia(c.getAttribute('r') ?? '').columna <= hastaColumna) f.removeChild(c)
      }
      if (hijos(f, 'c').length === 0) this.sheetData.removeChild(f)
    }
  }

  /**
   * Ancho (en caracteres, unidad de Excel) de las columnas entre `desde` y `hasta` ("H", "J").
   * Crea `<cols>` si la hoja no lo tenía (la plantilla usa el ancho por defecto): va después de
   * `<sheetFormatPr>` y antes de `<sheetData>`, como pide el esquema de Excel.
   */
  anchoDeColumna(desde: string, hasta: string, caracteres: number): void {
    let cols = elementos(this.doc, 'cols')[0]
    if (!cols) {
      cols = this.doc.createElementNS(NS.principal, 'cols')
      this.doc.documentElement.insertBefore(cols, this.sheetData)
    }
    const col = this.doc.createElementNS(NS.principal, 'col')
    col.setAttribute('min', String(numeroDeColumna(desde)))
    col.setAttribute('max', String(numeroDeColumna(hasta)))
    col.setAttribute('width', String(caracteres))
    col.setAttribute('customWidth', '1')
    cols.appendChild(col)
  }

  /** Alto en puntos de una fila: el suyo (ht) o el de la hoja por defecto. */
  altoDeFila(numero: number): number {
    const ht = this.fila(numero, false)?.getAttribute('ht')
    if (ht) return Number(ht)
    return Number(elementos(this.doc, 'sheetFormatPr')[0]?.getAttribute('defaultRowHeight') ?? 15)
  }

  /**
   * Ancho en caracteres de una columna: el de `<cols>` o el de la hoja por defecto
   * (defaultColWidth, o baseColWidth + 5 píxeles de margen: ECMA-376, 18.3.1.81).
   */
  caracteresDeColumna(numero: number): number {
    const col = elementos(this.doc, 'col').find(
      (c) => Number(c.getAttribute('min')) <= numero && numero <= Number(c.getAttribute('max')),
    )
    const ancho = col?.getAttribute('width')
    if (ancho) return Number(ancho)
    const formato = elementos(this.doc, 'sheetFormatPr')[0]
    const porDefecto = formato?.getAttribute('defaultColWidth')
    if (porDefecto) return Number(porDefecto)
    return Number(formato?.getAttribute('baseColWidth') ?? 8) + 5 / 7
  }

  /** Celdas combinadas que contienen la celda (columnas y filas desde 1); la celda sola si no. */
  rangoCombinado(ref: string): { c1: number; r1: number; c2: number; r2: number } {
    const { columna, fila } = separarReferencia(ref)
    for (const combinada of elementos(this.doc, 'mergeCell')) {
      const [inicio, fin] = (combinada.getAttribute('ref') ?? '').split(':')
      if (!inicio || !fin) continue
      const a = separarReferencia(inicio)
      const b = separarReferencia(fin)
      if (a.columna <= columna && columna <= b.columna && a.fila <= fila && fila <= b.fila) {
        return { c1: a.columna, r1: a.fila, c2: b.columna, r2: b.fila }
      }
    }
    return { c1: columna, r1: fila, c2: columna, r2: fila }
  }

  /** Ajusta la última fila de <dimension> a la última fila con datos. */
  ajustarDimension(): void {
    const dimension = elementos(this.doc, 'dimension')[0]
    const ultima = Math.max(1, ...this.filas().map((f) => Number(f.getAttribute('r'))))
    const ref = dimension?.getAttribute('ref')
    if (dimension && ref) dimension.setAttribute('ref', rangoHastaFila(ref, ultima))
  }

  /** Quita la selección de la pestaña (para las hojas copiadas). */
  quitarSeleccion(): void {
    for (const v of elementos(this.doc, 'sheetView')) v.removeAttribute('tabSelected')
  }

  /**
   * Encabezado de impresión centrado (bitácora, Fase 9.3a): no cambia ninguna celda. Reemplaza el
   * que hubiera. En el código de Excel «&» es especial: se escribe «&&».
   */
  encabezadoDeImpresion(texto: string): void {
    for (const viejo of elementos(this.doc, 'headerFooter')) viejo.remove()
    const raiz = this.doc.documentElement
    const headerFooter = this.doc.createElementNS(NS.principal, 'headerFooter')
    const oddHeader = this.doc.createElementNS(NS.principal, 'oddHeader')
    oddHeader.textContent = `&C${texto.replace(/&/g, '&&')}`
    headerFooter.appendChild(oddHeader)
    // Va después de pageMargins/pageSetup y antes de lo que sigue en el esquema de la hoja.
    const siguiente = Array.from(raiz.children).find((el) =>
      DESPUES_DEL_ENCABEZADO.includes(el.localName),
    )
    raiz.insertBefore(headerFooter, siguiente ?? null)
  }
}

/** Elementos de la hoja que el esquema de Excel pone después de <headerFooter>. */
const DESPUES_DEL_ENCABEZADO = [
  'rowBreaks',
  'colBreaks',
  'customProperties',
  'cellWatches',
  'ignoredErrors',
  'smartTags',
  'drawing',
  'legacyDrawing',
  'legacyDrawingHF',
  'drawingHF',
  'picture',
  'oleObjects',
  'controls',
  'webPublishItems',
  'tableParts',
  'extLst',
]

// --- Libro --------------------------------------------------------------------------------

export interface ResultadoLibro {
  datos: Uint8Array
  /** Avisos para mostrar al usuario (p. ej. aeronaves sin hoja en la plantilla). */
  avisos: string[]
}

/** Un libro .xlsx abierto desde la plantilla. */
export class LibroExcel {
  private readonly documentos = new Map<string, Document>()
  /** Partes que se cambiaron: solo esas se vuelven a escribir; las demás quedan idénticas. */
  private readonly modificados = new Set<string>()
  private estilosDelLibro: EstilosExcel | null = null
  private readonly zip: JSZip

  private constructor(zip: JSZip) {
    this.zip = zip
  }

  static async abrir(plantilla: ArrayBuffer | Uint8Array): Promise<LibroExcel> {
    let zip: JSZip
    try {
      zip = await JSZip.loadAsync(plantilla)
    } catch {
      throw new ErrorDePlantilla('La plantilla no es un archivo .xlsx válido.')
    }
    const libro = new LibroExcel(zip)
    for (const ruta of [
      '[Content_Types].xml',
      'xl/workbook.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
    ]) {
      await libro.cargar(ruta)
    }
    return libro
  }

  private async cargar(ruta: string): Promise<Document> {
    const ya = this.documentos.get(ruta)
    if (ya) return ya
    const archivo = this.zip.file(ruta)
    if (!archivo) throw new ErrorDePlantilla(`La plantilla no tiene la parte ${ruta}.`)
    const doc = parsearXml(await archivo.async('string'), ruta)
    this.documentos.set(ruta, doc)
    return doc
  }

  private documento(ruta: string): Document {
    return this.documentos.get(ruta) as Document
  }

  /** Documento ya cargado que se va a cambiar. */
  private editar(ruta: string): Document {
    this.modificados.add(ruta)
    return this.documento(ruta)
  }

  private async cargarParaEditar(ruta: string): Promise<Document> {
    const doc = await this.cargar(ruta)
    this.modificados.add(ruta)
    return doc
  }

  private get libro(): Document {
    return this.documento('xl/workbook.xml')
  }

  get estilos(): EstilosExcel {
    this.estilosDelLibro ??= new EstilosExcel(this.editar('xl/styles.xml'))
    return this.estilosDelLibro
  }

  nombresDeHojas(): string[] {
    return elementos(this.libro, 'sheet').map((s) => s.getAttribute('name') ?? '')
  }

  private elementoDeHoja(nombre: string): Element {
    const hoja = elementos(this.libro, 'sheet').find((s) => s.getAttribute('name') === nombre)
    if (!hoja) throw new ErrorDePlantilla(`La plantilla no tiene la hoja «${nombre}».`)
    return hoja
  }

  private rutaDeHoja(nombre: string): string {
    const id = this.elementoDeHoja(nombre).getAttributeNS(NS.relacionesDoc, 'id')
    const rel = elementos(this.documento('xl/_rels/workbook.xml.rels'), 'Relationship').find(
      (r) => r.getAttribute('Id') === id,
    )
    const destino = rel?.getAttribute('Target')
    if (!destino) throw new ErrorDePlantilla(`No se encontró el archivo de la hoja «${nombre}».`)
    return resolverDestino('xl/', destino)
  }

  /**
   * Cambia el nombre de una hoja (bitácora: «Hoja1» → «<piloto> <periodo>»). Solo para hojas que
   * ninguna fórmula ni nombre definido mencione: esas referencias no se reescriben.
   */
  renombrarHoja(nombre: string, nuevoNombre: string): void {
    this.editar('xl/workbook.xml')
    this.elementoDeHoja(nombre).setAttribute('name', nuevoNombre)
  }

  async hoja(nombre: string): Promise<HojaExcel> {
    const ruta = this.rutaDeHoja(nombre)
    return new HojaExcel(await this.cargarParaEditar(ruta), ruta)
  }

  /** Partes relacionadas con una hoja (tablas, dibujos…), con su ruta dentro del zip. */
  private async relacionesDeParte(ruta: string): Promise<{ tipo: string; ruta: string }[]> {
    const rutaRels = relacionesDe(ruta)
    if (!this.zip.file(rutaRels) && !this.documentos.has(rutaRels)) return []
    const doc = await this.cargar(rutaRels)
    return elementos(doc, 'Relationship').map((r) => ({
      tipo: r.getAttribute('Type') ?? '',
      ruta: resolverDestino(carpetaDe(ruta), r.getAttribute('Target') ?? ''),
    }))
  }

  /** La tabla de Excel (ListObject) de una hoja con ese nombre, o la única que tenga. */
  async tablaDeHoja(hoja: HojaExcel, nombreTabla?: string): Promise<Element> {
    for (const rel of await this.relacionesDeParte(hoja.ruta)) {
      if (!rel.tipo.endsWith('/table')) continue
      const tabla = (await this.cargar(rel.ruta)).documentElement
      if (nombreTabla === undefined || tabla.getAttribute('name') === nombreTabla) {
        this.modificados.add(rel.ruta)
        return tabla
      }
    }
    throw new ErrorDePlantilla(
      `La hoja ${hoja.ruta} no tiene la tabla ${nombreTabla ?? ''}`.trim() + '.',
    )
  }

  /**
   * Cambia la última fila del rango de una tabla y de su filtro. Quita los filtros y el orden
   * guardados (eran de los datos de ejemplo de la plantilla).
   */
  static ajustarTabla(tabla: Element, ultimaFila: number): void {
    const rango = rangoHastaFila(tabla.getAttribute('ref') ?? 'A1', ultimaFila)
    tabla.setAttribute('ref', rango)
    for (const filtro of hijos(tabla, 'autoFilter')) {
      filtro.setAttribute('ref', rango)
      for (const hijo of Array.from(filtro.children)) filtro.removeChild(hijo)
    }
    for (const orden of hijos(tabla, 'sortState')) tabla.removeChild(orden)
  }

  private siguienteRuta(prefijo: string, extension: string): string {
    const usadas = new Set([...Object.keys(this.zip.files), ...this.documentos.keys()])
    let n = 1
    while (usadas.has(`${prefijo}${n}${extension}`)) n++
    return `${prefijo}${n}${extension}`
  }

  private agregarTipo(ruta: string, tipo: string): void {
    const doc = this.editar('[Content_Types].xml')
    const override = doc.createElementNS(NS.tipos, 'Override')
    override.setAttribute('PartName', `/${ruta}`)
    override.setAttribute('ContentType', tipo)
    doc.documentElement.appendChild(override)
  }

  /** Copia el tipo de contenido explícito de una parte (si tiene) a su copia. */
  private copiarTipo(origen: string, destino: string): void {
    const tipo = elementos(this.documento('[Content_Types].xml'), 'Override')
      .find((o) => o.getAttribute('PartName') === `/${origen}`)
      ?.getAttribute('ContentType')
    if (tipo) this.agregarTipo(destino, tipo)
  }

  /** Copia una parte (y su archivo de relaciones, si tiene) a otra ruta. */
  private async copiarParte(origen: string, destino: string): Promise<void> {
    const archivo = this.zip.file(origen)
    if (!archivo) throw new ErrorDePlantilla(`La plantilla no tiene la parte ${origen}.`)
    this.zip.file(destino, await archivo.async('uint8array'), SIN_CARPETAS)
    const rels = this.zip.file(relacionesDe(origen))
    if (rels) this.zip.file(relacionesDe(destino), await rels.async('uint8array'), SIN_CARPETAS)
    this.copiarTipo(origen, destino)
  }

  /** Tablas (ListObjects) del libro: su id y su nombre. */
  private async tablasDelLibro(): Promise<{ id: number; nombre: string }[]> {
    const rutas = new Set(
      [...Object.keys(this.zip.files), ...this.documentos.keys()].filter((r) =>
        /^xl\/tables\/[^/]+\.xml$/.test(r),
      ),
    )
    const tablas: { id: number; nombre: string }[] = []
    for (const ruta of rutas) {
      const tabla = (await this.cargar(ruta)).documentElement
      tablas.push({
        id: Number(tabla.getAttribute('id')),
        nombre: tabla.getAttribute('name') ?? '',
      })
    }
    return tablas
  }

  /**
   * Copia la tabla de una hoja para la hoja copiada: id nuevo y nombre nuevo único ("Tabla24"
   * → "Tabla24_2"), con sus fórmulas de columna renombradas. Devuelve el nombre anterior y
   * el nuevo.
   */
  private async copiarTabla(
    origen: string,
    destino: string,
  ): Promise<{ anterior: string; nuevo: string }> {
    const copia = parsearXml(serializarXml(await this.cargar(origen)), destino)
    const tabla = copia.documentElement
    const anterior = tabla.getAttribute('name') ?? ''
    const existentes = await this.tablasDelLibro()
    const usados = new Set(
      [
        ...existentes.map((t) => t.nombre),
        ...elementos(this.libro, 'definedName').map((d) => d.getAttribute('name') ?? ''),
      ].map((n) => n.toLowerCase()),
    )
    let k = 2
    while (usados.has(`${anterior}_${k}`.toLowerCase())) k++
    const nuevo = `${anterior}_${k}`
    tabla.setAttribute('id', String(Math.max(0, ...existentes.map((t) => t.id)) + 1))
    tabla.setAttribute('name', nuevo)
    tabla.setAttribute('displayName', nuevo)
    for (const f of elementos(copia, 'calculatedColumnFormula')) {
      f.textContent = renombrarTabla(f.textContent ?? '', anterior, nuevo)
    }
    quitarIdsDeRevision(copia)
    this.documentos.set(destino, copia)
    this.modificados.add(destino)
    this.copiarTipo(origen, destino)
    return { anterior, nuevo }
  }

  /**
   * Agrega una copia idéntica de la hoja `nombre` con otro nombre, justo después de la hoja
   * `despuesDe` (más de 5 pilotos, o aeronaves sin hoja en CONTROL DE VUELOS). Copia también
   * su dibujo (logo), la configuración de impresión y su tabla (con nombre nuevo; las fórmulas
   * de la hoja que la nombran se renombran). La copia sale de la hoja tal como está en ese
   * momento: se debe clonar antes de llenarla.
   */
  async clonarHoja(nombre: string, nuevoNombre: string, despuesDe: string): Promise<void> {
    const origen = this.rutaDeHoja(nombre)
    const destino = this.siguienteRuta('xl/worksheets/sheet', '.xml')
    const copia = parsearXml(serializarXml(await this.cargar(origen)), destino)
    this.documentos.set(destino, copia)
    this.modificados.add(destino)
    new HojaExcel(copia, destino).quitarSeleccion()
    // Los ids de revisión (xr:uid) son opcionales; se quitan para no repetirlos.
    quitarIdsDeRevision(copia)

    const rutaRels = relacionesDe(origen)
    if (this.zip.file(rutaRels)) {
      const rels = parsearXml(serializarXml(await this.cargar(rutaRels)), relacionesDe(destino))
      for (const r of elementos(rels, 'Relationship')) {
        const tipo = r.getAttribute('Type') ?? ''
        const parte = resolverDestino(carpetaDe(origen), r.getAttribute('Target') ?? '')
        let nueva: string
        if (tipo.endsWith('/table')) {
          nueva = this.siguienteRuta('xl/tables/table', '.xml')
          const { anterior, nuevo } = await this.copiarTabla(parte, nueva)
          for (const f of elementos(copia, 'f')) {
            f.textContent = renombrarTabla(f.textContent ?? '', anterior, nuevo)
          }
        } else if (tipo.endsWith('/drawing')) {
          nueva = this.siguienteRuta('xl/drawings/drawing', '.xml')
          await this.copiarParte(parte, nueva)
        } else if (tipo.endsWith('/printerSettings')) {
          nueva = this.siguienteRuta('xl/printerSettings/printerSettings', '.bin')
          await this.copiarParte(parte, nueva)
        } else {
          throw new ErrorDePlantilla(
            `La hoja «${nombre}» tiene una parte que no se puede copiar (${archivoDe(tipo)}).`,
          )
        }
        r.setAttribute('Target', `../${nueva.slice('xl/'.length)}`)
      }
      this.documentos.set(relacionesDe(destino), rels)
      this.modificados.add(relacionesDe(destino))
    }

    const relsLibro = this.editar('xl/_rels/workbook.xml.rels')
    const ids = new Set(elementos(relsLibro, 'Relationship').map((r) => r.getAttribute('Id')))
    let n = 1
    while (ids.has(`rId${n}`)) n++
    const relacion = relsLibro.createElementNS(NS.relacionesPaquete, 'Relationship')
    relacion.setAttribute('Id', `rId${n}`)
    relacion.setAttribute('Type', RELACION_HOJA)
    relacion.setAttribute('Target', destino.slice('xl/'.length))
    relsLibro.documentElement.appendChild(relacion)

    this.editar('xl/workbook.xml')
    const hojas = elementos(this.libro, 'sheet')
    const anterior = this.elementoDeHoja(despuesDe)
    const indice = hojas.indexOf(anterior) + 1
    const nuevaHoja = this.libro.createElementNS(NS.principal, 'sheet')
    nuevaHoja.setAttribute('name', nuevoNombre)
    const sheetIds = hojas.map((h) => Number(h.getAttribute('sheetId')))
    nuevaHoja.setAttribute('sheetId', String(Math.max(0, ...sheetIds) + 1))
    nuevaHoja.setAttributeNS(NS.relacionesDoc, 'r:id', `rId${n}`)
    anterior.after(nuevaHoja)
    // Las referencias por posición de hoja se corren una.
    for (const vista of elementos(this.libro, 'workbookView')) {
      const activa = Number(vista.getAttribute('activeTab') ?? '0')
      if (activa >= indice) vista.setAttribute('activeTab', String(activa + 1))
    }
    for (const nombreDefinido of elementos(this.libro, 'definedName')) {
      const local = nombreDefinido.getAttribute('localSheetId')
      if (local !== null && Number(local) >= indice) {
        nombreDefinido.setAttribute('localSheetId', String(Number(local) + 1))
      }
    }
    this.agregarTipo(destino, TIPO_HOJA)
  }

  /** Documento de relaciones de una parte; si no existe, se crea vacío. */
  private async relacionesParaEditar(ruta: string): Promise<Document> {
    const rutaRels = relacionesDe(ruta)
    if (this.zip.file(rutaRels) || this.documentos.has(rutaRels)) {
      return this.cargarParaEditar(rutaRels)
    }
    const doc = parsearXml(`<Relationships xmlns="${NS.relacionesPaquete}"/>`, rutaRels)
    this.documentos.set(rutaRels, doc)
    this.modificados.add(rutaRels)
    return doc
  }

  /** Agrega una relación y devuelve su id (rId1, rId2… el primero libre). */
  private static relacionar(rels: Document, tipo: string, destino: string): string {
    const ids = new Set(elementos(rels, 'Relationship').map((r) => r.getAttribute('Id')))
    let n = 1
    while (ids.has(`rId${n}`)) n++
    const relacion = rels.createElementNS(NS.relacionesPaquete, 'Relationship')
    relacion.setAttribute('Id', `rId${n}`)
    relacion.setAttribute('Type', tipo)
    relacion.setAttribute('Target', destino)
    rels.documentElement.appendChild(relacion)
    return `rId${n}`
  }

  /** Dibujo de la hoja (logo…); si no tiene, se crea uno vacío y se enlaza a la hoja. */
  private async dibujoDeHoja(hoja: HojaExcel): Promise<string> {
    const enlace = elementos(hoja.doc, 'drawing')[0]
    if (enlace) {
      const id = enlace.getAttributeNS(NS.relacionesDoc, 'id')
      const rels = await this.cargar(relacionesDe(hoja.ruta))
      const destino = elementos(rels, 'Relationship')
        .find((r) => r.getAttribute('Id') === id)
        ?.getAttribute('Target')
      if (!destino) throw new ErrorDePlantilla(`No se encontró el dibujo de la hoja ${hoja.ruta}.`)
      return resolverDestino(carpetaDe(hoja.ruta), destino)
    }
    const ruta = this.siguienteRuta('xl/drawings/drawing', '.xml')
    this.documentos.set(
      ruta,
      parsearXml(`<xdr:wsDr xmlns:xdr="${NS_DIBUJO}" xmlns:a="${NS_DRAWINGML}"/>`, ruta),
    )
    this.modificados.add(ruta)
    this.agregarTipo(ruta, TIPO_DIBUJO)
    const id = LibroExcel.relacionar(
      await this.relacionesParaEditar(hoja.ruta),
      RELACION_DIBUJO,
      `../${ruta.slice('xl/'.length)}`,
    )
    const nuevo = hoja.doc.createElementNS(NS.principal, 'drawing')
    nuevo.setAttributeNS(NS.relacionesDoc, 'r:id', id)
    const raiz = hoja.doc.documentElement
    const siguiente = Array.from(raiz.children).find((el) =>
      DESPUES_DEL_ENCABEZADO.slice(DESPUES_DEL_ENCABEZADO.indexOf('drawing') + 1).includes(
        el.localName,
      ),
    )
    raiz.insertBefore(nuevo, siguiente ?? null)
    return ruta
  }

  /**
   * Agrega una imagen PNG a la hoja (firma del Director de operaciones, Fase 9.3c), con tamaño
   * fijo desde una celda (oneCellAnchor): `columna` y `fila` desde 1; `dx`, `dy`, `ancho` y
   * `alto` en puntos. Si la hoja ya tiene dibujo (logo) se agrega a ese; si no, se crea.
   */
  async agregarImagen(
    nombreHoja: string,
    png: Uint8Array,
    ancla: { columna: number; fila: number; dx: number; dy: number; ancho: number; alto: number },
    nombre: string,
  ): Promise<void> {
    const hoja = await this.hoja(nombreHoja)
    const rutaDibujo = await this.dibujoDeHoja(hoja)
    const dibujo = await this.cargarParaEditar(rutaDibujo)

    const rutaImagen = this.siguienteRuta('xl/media/image', '.png')
    this.zip.file(rutaImagen, png, SIN_CARPETAS)
    const tipos = this.editar('[Content_Types].xml')
    const tienePng = elementos(tipos, 'Default').some(
      (d) => d.getAttribute('Extension')?.toLowerCase() === 'png',
    )
    if (!tienePng) {
      const porDefecto = tipos.createElementNS(NS.tipos, 'Default')
      porDefecto.setAttribute('Extension', 'png')
      porDefecto.setAttribute('ContentType', 'image/png')
      tipos.documentElement.insertBefore(porDefecto, tipos.documentElement.firstChild)
    }
    const idImagen = LibroExcel.relacionar(
      await this.relacionesParaEditar(rutaDibujo),
      RELACION_IMAGEN,
      `../media/${archivoDe(rutaImagen)}`,
    )

    const id =
      Math.max(0, ...elementos(dibujo, 'cNvPr').map((c) => Number(c.getAttribute('id')))) + 1
    const emu = (puntos: number) => String(Math.round(puntos * EMU_POR_PUNTO))
    const cx = emu(ancla.ancho)
    const cy = emu(ancla.alto)
    const fragmento = parsearXml(
      `<xdr:oneCellAnchor xmlns:xdr="${NS_DIBUJO}" xmlns:a="${NS_DRAWINGML}" xmlns:r="${NS.relacionesDoc}">` +
        `<xdr:from><xdr:col>${ancla.columna - 1}</xdr:col><xdr:colOff>${emu(ancla.dx)}</xdr:colOff>` +
        `<xdr:row>${ancla.fila - 1}</xdr:row><xdr:rowOff>${emu(ancla.dy)}</xdr:rowOff></xdr:from>` +
        `<xdr:ext cx="${cx}" cy="${cy}"/>` +
        `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${id}" name="${escaparAtributo(nombre)}"/>` +
        `<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
        `<xdr:blipFill><a:blip r:embed="${idImagen}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
        `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
        `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>` +
        `<xdr:clientData/></xdr:oneCellAnchor>`,
      rutaDibujo,
    )
    dibujo.documentElement.appendChild(dibujo.importNode(fragmento.documentElement, true))
  }

  /**
   * Libro final: recálculo completo al abrir (las fórmulas de la plantilla se actualizan con
   * los datos nuevos) y sin la cadena de cálculo anterior, como `finishZip` del prototipo.
   */
  async generar(): Promise<Uint8Array> {
    this.editar('xl/workbook.xml')
    const calcPr = elementos(this.libro, 'calcPr')[0]
    if (calcPr) {
      calcPr.setAttribute('fullCalcOnLoad', '1')
    } else {
      const nuevo = this.libro.createElementNS(NS.principal, 'calcPr')
      nuevo.setAttribute('fullCalcOnLoad', '1')
      const despues = elementos(this.libro, 'definedNames')[0] ?? elementos(this.libro, 'sheets')[0]
      despues.after(nuevo)
    }
    if (this.zip.file('xl/calcChain.xml')) {
      this.zip.remove('xl/calcChain.xml')
      for (const o of elementos(this.editar('[Content_Types].xml'), 'Override')) {
        if (o.getAttribute('PartName') === '/xl/calcChain.xml') o.remove()
      }
      for (const r of elementos(this.editar('xl/_rels/workbook.xml.rels'), 'Relationship')) {
        if ((r.getAttribute('Type') ?? '').endsWith('/calcChain')) r.remove()
      }
    }
    for (const ruta of this.modificados) {
      this.zip.file(ruta, serializarXml(this.documento(ruta)), SIN_CARPETAS)
    }
    return this.zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
  }
}
