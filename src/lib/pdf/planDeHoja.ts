/**
 * Plano de dibujo de una hoja de Excel en páginas de PDF (Fase 7.2, ADR-0011). Es una función
 * pura: recibe la hoja leída, los estilos y las medidas del texto, y devuelve, por página, los
 * rellenos, imágenes, líneas y textos con su posición en puntos. `escritorPdf` los dibuja con
 * pdf-lib; las pruebas revisan el plano. Prototipo: `XP.render`.
 *
 * Como Excel:
 * - anchos de columna en píxeles (ECMA-376, 18.3.1.13) y altos de fila en puntos; las filas y
 *   columnas ocultas no se dibujan;
 * - relleno y bordes de la celda, del estilo de la tabla (encabezado, bandas) y del formato
 *   condicional; letra, tamaño, negrita, cursiva y color de la fuente;
 * - texto alineado (horizontal y vertical), con ajuste de línea, «Reducir hasta ajustar», que
 *   se extiende a las celdas vacías de al lado si no cabe, y números que no caben como «###»;
 * - celdas combinadas;
 * - una sola página escalada para que quepa (HORAS, PROGRAMACIÓN), o páginas del ancho de la
 *   hoja que repiten las filas del encabezado (CONTROL DE VUELOS).
 */
import { EvaluadorCondicional, type RangosExternos } from './condiciones'
import type { EstiloDeTabla, ElementoDeTabla } from './estilosDeTabla'
import {
  NEGRO,
  type BordeCelda,
  type EstilosLibro,
  type FormatoDiferencial,
  type LadoDeBorde,
  type Rgb,
} from './estilosLibro'
import { formatearValor } from './formatoNumero'
import {
  claveDeCelda,
  type HojaLeida,
  type ImagenDeHoja,
  type Rango,
  type TablaDeHoja,
  type Valor,
} from './lectorLibro'

/** 0 normal, 1 negrita, 2 cursiva, 3 negrita cursiva. */
export type Variante = 0 | 1 | 2 | 3

/** Medidas del texto con la fuente incrustada (pdf-lib en la app; fijas en algunas pruebas). */
export interface MetricasDeTexto {
  ancho(texto: string, variante: Variante, tamano: number): number
  /** Distancia de la línea base al tope de las letras (positiva). */
  ascenso(variante: Variante, tamano: number): number
  /** Distancia de la línea base al fondo de las letras (positiva). */
  descenso(variante: Variante, tamano: number): number
}

/** Página en puntos (1/72 de pulgada) y margen igual en los cuatro lados. */
export interface FormatoPagina {
  ancho: number
  alto: number
  margen: number
}

export interface TrabajoDeHoja {
  hoja: string
  /** Última fila que se dibuja (por defecto, la de <dimension>). */
  ultimaFila?: number
  /** Última columna que se dibuja (por defecto, la de <dimension>). */
  ultimaColumna?: number
  /**
   * Si se da, la hoja se reparte en páginas del ancho de la hoja y estas primeras filas se
   * repiten arriba de cada página. Si no, toda la hoja va en una página.
   */
  filasDeEncabezado?: number
}

export interface Recorte {
  x: number
  y: number
  ancho: number
  alto: number
}

export interface RellenoPlano {
  x: number
  y: number
  ancho: number
  alto: number
  color: Rgb
}

export interface LineaPlano {
  x1: number
  y1: number
  x2: number
  y2: number
  grosor: number
  color: Rgb
  guiones?: number[]
}

export interface ImagenPlano {
  ruta: string
  x: number
  y: number
  ancho: number
  alto: number
}

export interface TextoPlano {
  texto: string
  /** Inicio de la línea base. */
  x: number
  y: number
  tamano: number
  variante: Variante
  color: Rgb
  /** Fila y columna de la celda (para las pruebas). */
  fila: number
  columna: number
  recorte: Recorte
}

export interface PaginaPlano {
  ancho: number
  alto: number
  /** Escala de la hoja en la página (1 = tamaño real). */
  escala: number
  filas: number[]
  rellenos: RellenoPlano[]
  imagenes: ImagenPlano[]
  lineas: LineaPlano[]
  textos: TextoPlano[]
}

export interface PlanDeHoja {
  paginas: PaginaPlano[]
  /** Fórmulas de formato condicional que no se evaluaron. */
  reglasNoSoportadas: string[]
  /** Tablas con un estilo que la app no conoce (se dibujan sin él). */
  estilosDeTablaDesconocidos: string[]
}

const PUNTOS_POR_PIXEL = 0.75
const ANCHO_DE_DIGITO_PX = 7
/** Espacio entre el texto y el borde de la celda (2 px). */
const MARGEN_TEXTO = 1.5
const MARGEN_TEXTO_VERTICAL = 1
/** Solape de los rellenos para que no queden rayas finas entre celdas del mismo color. */
const SOLAPE = 0.15
const GROSOR_MINIMO = 0.25

/** Ancho en puntos de una columna de `ancho` caracteres (ECMA-376, 18.3.1.13, dígito de 7 px). */
export function anchoDeColumnaEnPuntos(ancho: number): number {
  const pixeles = Math.trunc(
    ((256 * ancho + Math.trunc(128 / ANCHO_DE_DIGITO_PX)) / 256) * ANCHO_DE_DIGITO_PX,
  )
  return pixeles * PUNTOS_POR_PIXEL
}

/** Grosor en píxeles y guiones (en grosores) de cada estilo de borde de Excel. */
const BORDES: Readonly<Record<string, { px: number; guiones?: number[]; doble?: boolean }>> = {
  hair: { px: 0.5 },
  thin: { px: 1 },
  medium: { px: 2 },
  thick: { px: 3 },
  dotted: { px: 1, guiones: [1, 1] },
  dashed: { px: 1, guiones: [3, 1] },
  mediumDashed: { px: 2, guiones: [3, 1] },
  dashDot: { px: 1, guiones: [3, 1, 1, 1] },
  mediumDashDot: { px: 2, guiones: [3, 1, 1, 1] },
  dashDotDot: { px: 1, guiones: [3, 1, 1, 1, 1, 1] },
  mediumDashDotDot: { px: 2, guiones: [3, 1, 1, 1, 1, 1] },
  slantDashDot: { px: 2, guiones: [3, 1, 1, 1] },
  double: { px: 1, doble: true },
}

interface Apariencia {
  relleno: Rgb | null
  borde: BordeCelda
  colorLetra: Rgb
  negrita: boolean
  cursiva: boolean
}

// --- Estilo de tabla --------------------------------------------------------------------

/** Zonas de un elemento del estilo de tabla que tocan la celda, de menor a mayor prioridad. */
function zonasDeTabla(
  tabla: TablaDeHoja,
  fila: number,
  columna: number,
): { elemento: ElementoDeTabla; zona: Rango }[] {
  const { rango } = tabla
  const finEncabezado = rango.r1 + tabla.filasDeEncabezado - 1
  const inicioTotales = rango.r2 - tabla.filasDeTotales + 1
  const primeraDato = finEncabezado + 1
  const ultimaDato = inicioTotales - 1
  const esDato = fila >= primeraDato && fila <= ultimaDato
  const zonas: { elemento: ElementoDeTabla; zona: Rango }[] = [
    { elemento: 'wholeTable', zona: rango },
  ]
  if (tabla.franjasDeColumnas && esDato) {
    const k = columna - rango.c1
    zonas.push({
      elemento: k % 2 === 0 ? 'firstColumnStripe' : 'secondColumnStripe',
      zona: { c1: columna, c2: columna, r1: primeraDato, r2: ultimaDato },
    })
  }
  if (tabla.franjasDeFilas && esDato) {
    const k = fila - primeraDato
    zonas.push({
      elemento: k % 2 === 0 ? 'firstRowStripe' : 'secondRowStripe',
      zona: { c1: rango.c1, c2: rango.c2, r1: fila, r2: fila },
    })
  }
  if (tabla.ultimaColumna && columna === rango.c2) {
    zonas.push({ elemento: 'lastColumn', zona: { ...rango, c1: rango.c2 } })
  }
  if (tabla.primeraColumna && columna === rango.c1) {
    zonas.push({ elemento: 'firstColumn', zona: { ...rango, c2: rango.c1 } })
  }
  if (tabla.filasDeEncabezado > 0 && fila <= finEncabezado) {
    zonas.push({ elemento: 'headerRow', zona: { ...rango, r2: finEncabezado } })
  }
  if (tabla.filasDeTotales > 0 && fila >= inicioTotales) {
    zonas.push({ elemento: 'totalRow', zona: { ...rango, r1: inicioTotales } })
  }
  return zonas
}

/** Bordes de un elemento sobre la celda: los de fuera en el contorno, vertical/horizontal dentro. */
function bordeEnZona(borde: BordeCelda, zona: Rango, fila: number, columna: number): BordeCelda {
  const resultado: BordeCelda = {}
  const izquierda = columna === zona.c1 ? borde.izquierda : borde.vertical
  const derecha = columna === zona.c2 ? borde.derecha : borde.vertical
  const arriba = fila === zona.r1 ? borde.arriba : borde.horizontal
  const abajo = fila === zona.r2 ? borde.abajo : borde.horizontal
  if (izquierda) resultado.izquierda = izquierda
  if (derecha) resultado.derecha = derecha
  if (arriba) resultado.arriba = arriba
  if (abajo) resultado.abajo = abajo
  return resultado
}

function formatoDeTabla(
  tabla: TablaDeHoja,
  estilo: EstiloDeTabla,
  fila: number,
  columna: number,
): FormatoDiferencial {
  const resultado: FormatoDiferencial = { borde: {} }
  for (const { elemento, zona } of zonasDeTabla(tabla, fila, columna)) {
    const dxf = estilo[elemento]
    if (!dxf) continue
    if (dxf.colorLetra) resultado.colorLetra = dxf.colorLetra
    if (dxf.negrita !== undefined) resultado.negrita = dxf.negrita
    if (dxf.cursiva !== undefined) resultado.cursiva = dxf.cursiva
    if (dxf.relleno) resultado.relleno = dxf.relleno
    Object.assign(resultado.borde, bordeEnZona(dxf.borde, zona, fila, columna))
  }
  return resultado
}

const mismoColor = (a: Rgb | null, b: Rgb | null): boolean =>
  a === b || (a !== null && b !== null && a.every((v, i) => Math.abs(v - b[i]) < 1e-6))

// --- Plano ------------------------------------------------------------------------------

export function planDeHoja(
  hoja: HojaLeida,
  estilos: EstilosLibro,
  trabajo: TrabajoDeHoja,
  pagina: FormatoPagina,
  metricas: MetricasDeTexto,
  externos: RangosExternos = new Map(),
): PlanDeHoja {
  const ultimaFila = trabajo.ultimaFila ?? hoja.dimension.filas
  const ultimaColumna = trabajo.ultimaColumna ?? hoja.dimension.columnas
  const condicional = new EvaluadorCondicional(hoja, externos)

  // Columnas: borde izquierdo de cada una (cx[c-1]) en puntos.
  const cx: number[] = [0]
  for (let c = 1; c <= ultimaColumna; c++) {
    const col = hoja.columnas.find((k) => c >= k.desde && c <= k.hasta)
    const ancho = col?.oculta ? 0 : anchoDeColumnaEnPuntos(col?.ancho ?? hoja.anchoPorDefecto)
    cx[c] = cx[c - 1] + ancho
  }
  const anchoHoja = cx[ultimaColumna]
  const alto = (r: number): number => {
    const f = hoja.filas.get(r)
    return f?.oculta ? 0 : (f?.alto ?? hoja.altoPorDefecto)
  }

  // Celdas combinadas: la primera dibuja; las demás se saltan.
  const combinadaDe = new Map<string, Rango>()
  for (const m of hoja.combinadas) {
    for (let r = m.r1; r <= m.r2; r++) {
      for (let c = m.c1; c <= m.c2; c++) combinadaDe.set(claveDeCelda(r, c), m)
    }
  }

  const estiloDe = (r: number, c: number): number => {
    const celda = hoja.celdas.get(claveDeCelda(r, c))
    if (celda) return celda.estilo
    const deFila = hoja.filas.get(r)?.estilo
    if (deFila !== null && deFila !== undefined) return deFila
    return hoja.columnas.find((k) => c >= k.desde && c <= k.hasta)?.estilo ?? 0
  }
  const valorDe = (r: number, c: number): Valor =>
    hoja.celdas.get(claveDeCelda(r, c))?.valor ?? null

  const desconocidos = hoja.tablas
    .filter((t) => t.nombreDeEstilo && !t.estilo)
    .map((t) => t.nombreDeEstilo)
  const tablaDe = (r: number, c: number): TablaDeHoja | undefined =>
    hoja.tablas.find(
      (t) => t.estilo && r >= t.rango.r1 && r <= t.rango.r2 && c >= t.rango.c1 && c <= t.rango.c2,
    )
  const colorPorDefecto = estilos.fuentes[0]?.color ?? null

  const apariencias = new Map<string, Apariencia>()
  const aparienciaDe = (r: number, c: number): Apariencia => {
    const clave = claveDeCelda(r, c)
    const ya = apariencias.get(clave)
    if (ya) return ya
    const xf = estilos.formatos[estiloDe(r, c)] ?? estilos.formatos[0]
    const fuente = estilos.fuentes[xf?.fuente ?? 0] ?? estilos.fuentes[0]
    const tabla = tablaDe(r, c)
    const deTabla = tabla?.estilo ? formatoDeTabla(tabla, tabla.estilo, r, c) : null
    const deCondicion = condicional.formato(r, c)
    const bordeCelda = estilos.bordes[xf?.borde ?? 0] ?? {}
    // La letra de la celda manda sobre la de la tabla solo si tiene un color propio.
    const colorPropio =
      xf?.aplicaFuente && !mismoColor(fuente?.color ?? null, colorPorDefecto)
        ? (fuente?.color ?? null)
        : null
    const apariencia: Apariencia = {
      relleno:
        deCondicion?.relleno ?? estilos.rellenos[xf?.relleno ?? 0] ?? deTabla?.relleno ?? null,
      borde: { ...deTabla?.borde, ...bordeCelda, ...deCondicion?.borde },
      colorLetra:
        deCondicion?.colorLetra ?? colorPropio ?? deTabla?.colorLetra ?? fuente?.color ?? NEGRO,
      negrita: deCondicion?.negrita ?? ((fuente?.negrita ?? false) || (deTabla?.negrita ?? false)),
      cursiva: deCondicion?.cursiva ?? ((fuente?.cursiva ?? false) || (deTabla?.cursiva ?? false)),
    }
    apariencias.set(clave, apariencia)
    return apariencia
  }

  // Páginas: filas de cada una y escala.
  const margen = pagina.margen
  const anchoUtil = pagina.ancho - 2 * margen
  const altoUtil = pagina.alto - 2 * margen
  const grupos: number[][] = []
  let escala: number
  if (trabajo.filasDeEncabezado !== undefined) {
    const encabezado = Array.from(
      { length: Math.min(trabajo.filasDeEncabezado, ultimaFila) },
      (_, i) => i + 1,
    )
    escala = Math.min(1, anchoUtil / anchoHoja)
    const disponible = altoUtil / escala
    const altoEncabezado = encabezado.reduce((s, r) => s + alto(r), 0)
    let actual: number[] = []
    let usado = 0
    for (let r = encabezado.length + 1; r <= ultimaFila; r++) {
      if (actual.length > 0 && altoEncabezado + usado + alto(r) > disponible) {
        grupos.push([...encabezado, ...actual])
        actual = []
        usado = 0
      }
      actual.push(r)
      usado += alto(r)
    }
    grupos.push([...encabezado, ...actual])
  } else {
    const filas = Array.from({ length: ultimaFila }, (_, i) => i + 1)
    const altoHoja = filas.reduce((s, r) => s + alto(r), 0)
    escala = Math.min(1, anchoUtil / anchoHoja, altoUtil / Math.max(altoHoja, 1))
    grupos.push(filas)
  }

  const paginas = grupos.map((filas) =>
    dibujarPagina({
      hoja,
      estilos,
      filas,
      ultimaFila,
      ultimaColumna,
      cx,
      alto,
      escala,
      pagina,
      metricas,
      combinadaDe,
      aparienciaDe,
      estiloDe,
      valorDe,
    }),
  )
  return {
    paginas,
    reglasNoSoportadas: [...condicional.reglasNoSoportadas],
    estilosDeTablaDesconocidos: [...new Set(desconocidos)],
  }
}

interface ContextoDePagina {
  hoja: HojaLeida
  estilos: EstilosLibro
  filas: number[]
  ultimaFila: number
  ultimaColumna: number
  cx: number[]
  alto: (r: number) => number
  escala: number
  pagina: FormatoPagina
  metricas: MetricasDeTexto
  combinadaDe: Map<string, Rango>
  aparienciaDe: (r: number, c: number) => Apariencia
  estiloDe: (r: number, c: number) => number
  valorDe: (r: number, c: number) => Valor
}

function dibujarPagina(ctx: ContextoDePagina): PaginaPlano {
  const { filas, cx, alto, escala: s, pagina, ultimaColumna } = ctx
  const enPagina = new Set(filas)
  // Tope de cada fila de la página (en puntos de la hoja, desde arriba).
  const ry = new Map<number, number>()
  let y = 0
  for (const r of filas) {
    ry.set(r, y)
    y += alto(r)
  }
  const X = (x: number) => pagina.margen + x * s
  const Y = (yy: number) => pagina.alto - pagina.margen - yy * s
  const plano: PaginaPlano = {
    ancho: pagina.ancho,
    alto: pagina.alto,
    escala: s,
    filas,
    rellenos: [],
    imagenes: [],
    lineas: [],
    textos: [],
  }

  /** Área (en puntos de la hoja) de la celda o de su combinación dentro de la página. */
  const area = (
    r: number,
    c: number,
  ): { x1: number; x2: number; y1: number; y2: number } | null => {
    const m = ctx.combinadaDe.get(claveDeCelda(r, c))
    if (m && (m.r1 !== r || m.c1 !== c)) {
      // Solo la primera celda visible de la combinación en esta página dibuja.
      const primeraVisible = filas.find((f) => f >= m.r1 && f <= m.r2)
      if (primeraVisible !== r || m.c1 !== c) return null
    }
    const c2 = m ? Math.min(m.c2, ultimaColumna) : c
    const filasDeArea = m ? filas.filter((f) => f >= m.r1 && f <= m.r2) : [r]
    const y1 = ry.get(filasDeArea[0]) ?? 0
    const y2 = filasDeArea.reduce((acc, f) => acc + alto(f), y1)
    return { x1: cx[c - 1], x2: cx[c2], y1, y2 }
  }

  // 1. Rellenos.
  for (const r of filas) {
    if (alto(r) === 0) continue
    for (let c = 1; c <= ultimaColumna; c++) {
      const a = area(r, c)
      if (!a || a.x2 === a.x1) continue
      const { relleno } = ctx.aparienciaDe(r, c)
      if (!relleno) continue
      plano.rellenos.push({
        x: X(a.x1) - SOLAPE,
        y: Y(a.y2) - SOLAPE,
        ancho: (a.x2 - a.x1) * s + 2 * SOLAPE,
        alto: (a.y2 - a.y1) * s + 2 * SOLAPE,
        color: relleno,
      })
    }
  }

  // 2. Imágenes que caben completas en las filas y columnas dibujadas.
  for (const imagen of ctx.hoja.imagenes) {
    const caja = cajaDeImagen(imagen, cx, ry, alto, ctx.ultimaFila, ultimaColumna, enPagina)
    if (!caja) continue
    plano.imagenes.push({
      ruta: imagen.ruta,
      x: X(caja.x1),
      y: Y(caja.y2),
      ancho: (caja.x2 - caja.x1) * s,
      alto: (caja.y2 - caja.y1) * s,
    })
  }

  // 3. Bordes (en una combinación, solo los del contorno).
  const linea = (x1: number, y1: number, x2: number, y2: number, lado: LadoDeBorde) => {
    const tipo = BORDES[lado.estilo] ?? BORDES.thin
    const grosor = Math.max(GROSOR_MINIMO, tipo.px * PUNTOS_POR_PIXEL * s)
    const base = { color: lado.color, grosor }
    const guiones = tipo.guiones?.map((g) => g * grosor)
    if (tipo.doble) {
      // Dos líneas finas separadas por una (3 px en total).
      const d = grosor
      const vertical = x1 === x2
      for (const k of [-d, d]) {
        plano.lineas.push({
          ...base,
          x1: X(x1) + (vertical ? k : 0),
          y1: Y(y1) + (vertical ? 0 : k),
          x2: X(x2) + (vertical ? k : 0),
          y2: Y(y2) + (vertical ? 0 : k),
        })
      }
      return
    }
    plano.lineas.push({
      ...base,
      x1: X(x1),
      y1: Y(y1),
      x2: X(x2),
      y2: Y(y2),
      ...(guiones ? { guiones } : {}),
    })
  }
  for (const r of filas) {
    if (alto(r) === 0) continue
    const y1 = ry.get(r) ?? 0
    const y2 = y1 + alto(r)
    for (let c = 1; c <= ultimaColumna; c++) {
      const x1 = cx[c - 1]
      const x2 = cx[c]
      if (x2 === x1) continue
      const { borde } = ctx.aparienciaDe(r, c)
      const m = ctx.combinadaDe.get(claveDeCelda(r, c))
      const primeraFila = m ? (filas.find((f) => f >= m.r1 && f <= m.r2) ?? m.r1) : r
      const ultimaFilaM = m ? ([...filas].reverse().find((f) => f >= m.r1 && f <= m.r2) ?? m.r2) : r
      if (borde.arriba && (!m || r === primeraFila)) linea(x1, y1, x2, y1, borde.arriba)
      if (borde.abajo && (!m || r === ultimaFilaM)) linea(x1, y2, x2, y2, borde.abajo)
      if (borde.izquierda && (!m || c === m.c1)) linea(x1, y1, x1, y2, borde.izquierda)
      if (borde.derecha && (!m || c === Math.min(m.c2, ultimaColumna))) {
        linea(x2, y1, x2, y2, borde.derecha)
      }
    }
  }

  // 4. Textos.
  for (const r of filas) {
    if (alto(r) === 0) continue
    for (let c = 1; c <= ultimaColumna; c++) {
      const valor = ctx.valorDe(r, c)
      if (valor === null || valor === '') continue
      const a = area(r, c)
      if (!a || a.x2 === a.x1) continue
      const texto = textoDeCelda(ctx, r, c, valor, a)
      if (!texto) continue
      for (const t of texto) {
        plano.textos.push({
          ...t,
          x: X(t.x),
          y: Y(t.y),
          tamano: t.tamano * s,
          recorte: {
            x: X(t.recorte.x),
            y: Y(t.recorte.y + t.recorte.alto),
            ancho: t.recorte.ancho * s,
            alto: t.recorte.alto * s,
          },
        })
      }
    }
  }
  return plano
}

function cajaDeImagen(
  imagen: ImagenDeHoja,
  cx: number[],
  ry: Map<number, number>,
  alto: (r: number) => number,
  ultimaFila: number,
  ultimaColumna: number,
  enPagina: Set<number>,
): { x1: number; x2: number; y1: number; y2: number } | null {
  const filaDesde = imagen.desde.fila + 1
  const colDesde = imagen.desde.columna + 1
  if (!enPagina.has(filaDesde) || filaDesde > ultimaFila || colDesde > ultimaColumna) return null
  const x1 = cx[imagen.desde.columna] + imagen.desde.dx
  const y1 = (ry.get(filaDesde) ?? 0) + imagen.desde.dy
  let x2: number
  let y2: number
  if (imagen.hasta) {
    const filaHasta = imagen.hasta.fila + 1
    const colHasta = imagen.hasta.columna + 1
    if (filaHasta > ultimaFila || colHasta > ultimaColumna || !enPagina.has(filaHasta)) return null
    x2 = cx[imagen.hasta.columna] + imagen.hasta.dx
    y2 = (ry.get(filaHasta) ?? 0) + Math.min(imagen.hasta.dy, alto(filaHasta))
  } else if (imagen.tamano) {
    x2 = x1 + imagen.tamano.ancho
    y2 = y1 + imagen.tamano.alto
  } else {
    return null
  }
  return x2 > x1 && y2 > y1 ? { x1, x2, y1, y2 } : null
}

type TextoEnHoja = Omit<TextoPlano, 'recorte'> & { recorte: Recorte }

function textoDeCelda(
  ctx: ContextoDePagina,
  r: number,
  c: number,
  valor: Exclude<Valor, null>,
  a: { x1: number; x2: number; y1: number; y2: number },
): TextoEnHoja[] | null {
  const { estilos, metricas } = ctx
  const xf = estilos.formatos[ctx.estiloDe(r, c)] ?? estilos.formatos[0]
  const fuente = estilos.fuentes[xf?.fuente ?? 0] ?? estilos.fuentes[0]
  const ap = ctx.aparienciaDe(r, c)
  const variante = ((ap.negrita ? 1 : 0) + (ap.cursiva ? 2 : 0)) as Variante
  let tamano = fuente?.tamano ?? 11
  const ajustar = xf?.ajustarTexto ?? false
  let texto = formatearValor(valor, xf?.codigoNumero ?? 'General')
  if (!ajustar) texto = texto.replace(/\r?\n/g, ' ')
  if (texto === '') return null

  const disponible = Math.max(0, a.x2 - a.x1 - 2 * MARGEN_TEXTO)
  const horizontal =
    xf?.horizontal && xf.horizontal !== 'general'
      ? xf.horizontal
      : typeof valor === 'number'
        ? 'right'
        : typeof valor === 'boolean'
          ? 'center'
          : 'left'
  const alineacion = /center/i.test(horizontal)
    ? 'center'
    : horizontal === 'right'
      ? 'right'
      : 'left'

  let lineas = [texto]
  let x1 = a.x1
  let x2 = a.x2
  if (ajustar) {
    lineas = ajustarLineas(texto, disponible, (t) => metricas.ancho(t, variante, tamano))
  } else {
    const ancho = metricas.ancho(texto, variante, tamano)
    if (ancho > disponible) {
      if (xf?.reducir) {
        tamano = tamano * (disponible / ancho)
      } else if (typeof valor === 'number') {
        // Excel muestra «###» cuando un número no cabe.
        const almohadilla = metricas.ancho('#', variante, tamano)
        lineas = ['#'.repeat(Math.max(1, Math.floor(disponible / almohadilla)))]
      } else {
        // El texto sigue sobre las celdas vacías de al lado (sin combinar).
        const libre = (col: number) =>
          col >= 1 &&
          col <= ctx.ultimaColumna &&
          (ctx.valorDe(r, col) === null || ctx.valorDe(r, col) === '') &&
          !ctx.combinadaDe.has(claveDeCelda(r, col))
        const esCombinada = ctx.combinadaDe.has(claveDeCelda(r, c))
        let izquierda = c
        let derecha = c
        const falta = () => ancho - (x2 - x1 - 2 * MARGEN_TEXTO)
        while (!esCombinada && falta() > 0) {
          const puedeDerecha = alineacion !== 'right' && libre(derecha + 1)
          const puedeIzquierda = alineacion !== 'left' && libre(izquierda - 1)
          if (!puedeDerecha && !puedeIzquierda) break
          if (puedeDerecha) {
            derecha++
            x2 = ctx.cx[derecha]
          }
          if (puedeIzquierda) {
            izquierda--
            x1 = ctx.cx[izquierda - 1]
          }
        }
      }
    }
  }

  const ascenso = metricas.ascenso(variante, tamano)
  const descenso = metricas.descenso(variante, tamano)
  const altoLinea = ascenso + descenso
  const altoBloque = lineas.length * altoLinea
  const vertical = xf?.vertical ?? 'bottom'
  const primeraBase =
    vertical === 'top' || vertical === 'justify' || vertical === 'distributed'
      ? a.y1 + MARGEN_TEXTO_VERTICAL + ascenso
      : vertical === 'center'
        ? a.y1 + (a.y2 - a.y1 - altoBloque) / 2 + ascenso
        : a.y2 - MARGEN_TEXTO_VERTICAL - descenso - (lineas.length - 1) * altoLinea

  const recorte: Recorte = { x: x1, y: a.y1, ancho: x2 - x1, alto: a.y2 - a.y1 }
  return lineas.map((linea, i) => {
    const ancho = metricas.ancho(linea, variante, tamano)
    const x =
      alineacion === 'right'
        ? a.x2 - MARGEN_TEXTO - ancho
        : alineacion === 'center'
          ? (a.x1 + a.x2) / 2 - ancho / 2
          : a.x1 + MARGEN_TEXTO
    return {
      texto: linea,
      x,
      y: primeraBase + i * altoLinea,
      tamano,
      variante,
      color: ap.colorLetra,
      fila: r,
      columna: c,
      recorte,
    }
  })
}

/** Ajuste de línea: parte por espacios; una palabra más ancha que la celda se parte por letras. */
export function ajustarLineas(
  texto: string,
  disponible: number,
  ancho: (t: string) => number,
): string[] {
  const lineas: string[] = []
  for (const parrafo of texto.split(/\r?\n/)) {
    let actual = ''
    for (const palabra of parrafo.split(/ +/)) {
      const prueba = actual ? `${actual} ${palabra}` : palabra
      if (ancho(prueba) <= disponible) {
        actual = prueba
        continue
      }
      if (actual) lineas.push(actual)
      let resto = palabra
      while (resto && ancho(resto) > disponible) {
        let n = resto.length - 1
        while (n > 1 && ancho(resto.slice(0, n)) > disponible) n--
        lineas.push(resto.slice(0, n))
        resto = resto.slice(n)
      }
      actual = resto
    }
    lineas.push(actual)
  }
  return lineas
}
