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

/** Elementos descendientes con ese nombre local (sin importar el espacio de nombres). */
export function elementos(raiz: Document | Element, nombre: string): Element[] {
  return Array.from(raiz.getElementsByTagNameNS('*', nombre))
}

const hijos = (el: Element, nombre: string): Element[] =>
  Array.from(el.children).filter((c) => c.localName === nombre)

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

const carpetaDe = (ruta: string): string => ruta.slice(0, ruta.lastIndexOf('/') + 1)
const archivoDe = (ruta: string): string => ruta.slice(ruta.lastIndexOf('/') + 1)
const relacionesDe = (ruta: string): string => `${carpetaDe(ruta)}_rels/${archivoDe(ruta)}.rels`

/** Ruta dentro del zip del destino de una relación ("../tables/table1.xml" desde una hoja). */
function resolverDestino(carpeta: string, destino: string): string {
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
 * (copias de un formato de celda con otro formato de número o relleno) al final.
 */
export class EstilosExcel {
  private readonly variantes = new Map<string, number>()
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

  /** Copia del formato de celda `xf` con otro formato de número y/o relleno (se reutiliza). */
  variante(xf: number, cambios: { numFmtId?: number; fillId?: number }): number {
    const clave = `${xf}|${cambios.numFmtId ?? ''}|${cambios.fillId ?? ''}`
    const ya = this.variantes.get(clave)
    if (ya !== undefined) return ya
    const cellXfs = this.contenedor('cellXfs')
    const original = hijos(cellXfs, 'xf')[xf]
    if (!original) throw new ErrorDePlantilla(`styles.xml no tiene el formato de celda ${xf}.`)
    const copia = original.cloneNode(true) as Element
    if (cambios.numFmtId !== undefined) {
      copia.setAttribute('numFmtId', String(cambios.numFmtId))
      copia.setAttribute('applyNumberFormat', '1')
    }
    if (cambios.fillId !== undefined) {
      copia.setAttribute('fillId', String(cambios.fillId))
      copia.setAttribute('applyFill', '1')
    }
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

  /** Copia de la fila (sin celdas) para crear filas nuevas con su alto y atributos. */
  modeloDeFila(numero: number): Element | undefined {
    return (this.fila(numero, false)?.cloneNode(false) as Element | undefined) ?? undefined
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
}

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
    this.zip.file(destino, await archivo.async('uint8array'))
    const rels = this.zip.file(relacionesDe(origen))
    if (rels) this.zip.file(relacionesDe(destino), await rels.async('uint8array'))
    this.copiarTipo(origen, destino)
  }

  /**
   * Agrega una copia idéntica de la hoja `nombre` con otro nombre, justo después de la hoja
   * `despuesDe` (opción A de Darío para más de 5 pilotos). Copia también su dibujo (logo) y la
   * configuración de impresión. La copia sale de la hoja tal como está en ese momento: se
   * debe clonar antes de llenarla.
   */
  async clonarHoja(nombre: string, nuevoNombre: string, despuesDe: string): Promise<void> {
    const origen = this.rutaDeHoja(nombre)
    const destino = this.siguienteRuta('xl/worksheets/sheet', '.xml')
    const copia = parsearXml(serializarXml(await this.cargar(origen)), destino)
    this.documentos.set(destino, copia)
    this.modificados.add(destino)
    new HojaExcel(copia, destino).quitarSeleccion()

    const rutaRels = relacionesDe(origen)
    if (this.zip.file(rutaRels)) {
      const rels = parsearXml(serializarXml(await this.cargar(rutaRels)), relacionesDe(destino))
      for (const r of elementos(rels, 'Relationship')) {
        const tipo = r.getAttribute('Type') ?? ''
        const parte = resolverDestino(carpetaDe(origen), r.getAttribute('Target') ?? '')
        let nueva: string
        if (tipo.endsWith('/drawing')) {
          nueva = this.siguienteRuta('xl/drawings/drawing', '.xml')
        } else if (tipo.endsWith('/printerSettings')) {
          nueva = this.siguienteRuta('xl/printerSettings/printerSettings', '.bin')
        } else {
          throw new ErrorDePlantilla(
            `La hoja «${nombre}» tiene una parte que no se puede copiar (${archivoDe(tipo)}).`,
          )
        }
        await this.copiarParte(parte, nueva)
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
      this.zip.file(ruta, serializarXml(this.documento(ruta)))
    }
    return this.zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
  }
}
