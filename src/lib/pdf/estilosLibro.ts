/**
 * Lectura de los estilos de un libro .xlsx para dibujarlo en PDF (Fase 7.2, ADR-0011): colores
 * (RGB, del tema con su matiz, o de la paleta indexada), fuentes, rellenos, bordes, formatos de
 * celda (cellXfs) y formatos diferenciales (dxfs, los del formato condicional y de los estilos
 * de tabla). Prototipo: `XP.theme`, `XP.color` y `XP.styles`.
 */
import { elementos } from '@/lib/excel/libroExcel'
import { codigoDeFormato } from './formatoNumero'

/** Color en el espacio de pdf-lib: rojo, verde y azul de 0 a 1. */
export type Rgb = readonly [number, number, number]

export const NEGRO: Rgb = [0, 0, 0]

export interface FuenteCelda {
  nombre: string
  tamano: number
  negrita: boolean
  cursiva: boolean
  /** null: automático (negro). */
  color: Rgb | null
}

export interface LadoDeBorde {
  estilo: string
  color: Rgb
}

export type NombreDeLado = 'izquierda' | 'derecha' | 'arriba' | 'abajo' | 'vertical' | 'horizontal'
export type BordeCelda = Partial<Record<NombreDeLado, LadoDeBorde>>

export interface FormatoCelda {
  codigoNumero: string
  fuente: number
  relleno: number
  borde: number
  horizontal: string | null
  vertical: string | null
  ajustarTexto: boolean
  /** «Reducir hasta ajustar» (shrinkToFit). */
  reducir: boolean
  aplicaFuente: boolean
}

/** Formato diferencial: solo lo que define (lo demás queda como está). */
export interface FormatoDiferencial {
  colorLetra?: Rgb
  negrita?: boolean
  cursiva?: boolean
  relleno?: Rgb
  borde: BordeCelda
}

export interface EstilosLibro {
  formatos: FormatoCelda[]
  fuentes: FuenteCelda[]
  rellenos: (Rgb | null)[]
  bordes: BordeCelda[]
  diferenciales: FormatoDiferencial[]
}

/**
 * Orden de los colores del tema según el índice `theme` de los estilos: Excel usa 0 = lt1
 * (fondo 1) y 1 = dk1 (texto 1), al revés que el orden del archivo del tema.
 */
const ORDEN_DEL_TEMA = [
  'lt1',
  'dk1',
  'lt2',
  'dk2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
] as const

/** Paleta indexada por defecto (ECMA-376, 18.8.27): 0–15 y los colores del sistema 64 y 65. */
const PALETA: Readonly<Record<number, string>> = {
  0: '000000',
  1: 'FFFFFF',
  2: 'FF0000',
  3: '00FF00',
  4: '0000FF',
  5: 'FFFF00',
  6: 'FF00FF',
  7: '00FFFF',
  8: '000000',
  9: 'FFFFFF',
  10: 'FF0000',
  11: '00FF00',
  12: '0000FF',
  13: 'FFFF00',
  14: 'FF00FF',
  15: '00FFFF',
  64: '000000',
  65: 'FFFFFF',
}

const hijo = (el: Element | undefined, nombre: string): Element | undefined =>
  el ? Array.from(el.children).find((c) => c.localName === nombre) : undefined

const hijosDe = (el: Element | undefined, nombre: string): Element[] =>
  el ? Array.from(el.children).filter((c) => c.localName === nombre) : []

/** Colores del tema en el orden de los índices de los estilos (hex RRGGBB). */
export function leerTema(tema: Document | null): string[] {
  const esquema = tema ? elementos(tema, 'clrScheme')[0] : undefined
  return ORDEN_DEL_TEMA.map((nombre) => {
    const el = hijo(esquema, nombre)
    const color = el?.children[0]
    return (color?.getAttribute('lastClr') ?? color?.getAttribute('val') ?? '000000').toUpperCase()
  })
}

function aRgb(hex: string): Rgb {
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as Rgb
}

/**
 * Matiz (tint) de Excel sobre la luminosidad HSL (ECMA-376, 18.8.19): si es negativo
 * oscurece (L·(1+tint)); si es positivo aclara (L·(1−tint) + tint).
 */
function conMatiz([r, g, b]: Rgb, matiz: number): Rgb {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0
  let s = 0
  let l = (max + min) / 2
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h /= 6
  }
  l = matiz < 0 ? l * (1 + matiz) : l * (1 - matiz) + matiz
  if (s === 0) return [l, l, l]
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const canal = (t: number) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t
    if (x < 1 / 6) return p + (q - p) * 6 * x
    if (x < 1 / 2) return q
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6
    return p
  }
  return [canal(h + 1 / 3), canal(h), canal(h - 1 / 3)]
}

/** Color de un elemento <color>, <fgColor> o <bgColor>; null si no define ninguno. */
export function leerColor(
  el: Element | undefined,
  tema: readonly string[],
  paleta: ReadonlyMap<number, string> = new Map(),
): Rgb | null {
  if (!el) return null
  let hex: string | null = null
  const rgb = el.getAttribute('rgb')
  const indiceTema = el.getAttribute('theme')
  const indexado = el.getAttribute('indexed')
  if (rgb) hex = rgb.slice(-6)
  else if (indiceTema !== null) hex = tema[Number(indiceTema)] ?? '000000'
  else if (indexado !== null) {
    const n = Number(indexado)
    hex = paleta.get(n) ?? PALETA[n] ?? '000000'
  } else if (el.getAttribute('auto') === '1') hex = '000000'
  if (hex === null) return null
  const color = aRgb(hex)
  const matiz = Number(el.getAttribute('tint') ?? 0)
  return matiz ? conMatiz(color, matiz) : color
}

const activo = (el: Element | undefined): boolean =>
  el !== undefined && el.getAttribute('val') !== '0' && el.getAttribute('val') !== 'false'

const verdadero = (valor: string | null | undefined): boolean => valor === '1' || valor === 'true'

function leerFuente(el: Element, tema: readonly string[], paleta: ReadonlyMap<number, string>) {
  return {
    nombre: hijo(el, 'name')?.getAttribute('val') ?? 'Calibri',
    tamano: Number(hijo(el, 'sz')?.getAttribute('val') ?? 11),
    negrita: activo(hijo(el, 'b')),
    cursiva: activo(hijo(el, 'i')),
    color: leerColor(hijo(el, 'color'), tema, paleta),
  }
}

const LADOS: [string, NombreDeLado][] = [
  ['left', 'izquierda'],
  ['start', 'izquierda'],
  ['right', 'derecha'],
  ['end', 'derecha'],
  ['top', 'arriba'],
  ['bottom', 'abajo'],
  ['vertical', 'vertical'],
  ['horizontal', 'horizontal'],
]

function leerBorde(
  el: Element | undefined,
  tema: readonly string[],
  paleta: ReadonlyMap<number, string>,
): BordeCelda {
  const borde: BordeCelda = {}
  for (const [xml, lado] of LADOS) {
    const ladoEl = hijo(el, xml)
    const estilo = ladoEl?.getAttribute('style')
    if (!ladoEl || !estilo || estilo === 'none') continue
    borde[lado] = { estilo, color: leerColor(hijo(ladoEl, 'color'), tema, paleta) ?? NEGRO }
  }
  return borde
}

/** Formato diferencial (<dxf>). En un dxf el relleno sólido es el color de fondo (bgColor). */
export function leerDiferencial(
  el: Element,
  tema: readonly string[],
  paleta: ReadonlyMap<number, string> = new Map(),
): FormatoDiferencial {
  const dxf: FormatoDiferencial = { borde: leerBorde(hijo(el, 'border'), tema, paleta) }
  const fuente = hijo(el, 'font')
  if (fuente) {
    const color = leerColor(hijo(fuente, 'color'), tema, paleta)
    if (color) dxf.colorLetra = color
    const b = hijo(fuente, 'b')
    if (b) dxf.negrita = activo(b)
    const i = hijo(fuente, 'i')
    if (i) dxf.cursiva = activo(i)
  }
  const patron = hijo(hijo(el, 'fill'), 'patternFill')
  if (patron && patron.getAttribute('patternType') !== 'none') {
    const relleno =
      leerColor(hijo(patron, 'bgColor'), tema, paleta) ??
      leerColor(hijo(patron, 'fgColor'), tema, paleta)
    if (relleno) dxf.relleno = relleno
  }
  return dxf
}

/** Estilos de xl/styles.xml. */
export function leerEstilos(estilos: Document, tema: readonly string[]): EstilosLibro {
  const raiz = estilos.documentElement
  const paleta = new Map<number, string>()
  hijosDe(hijo(hijo(raiz, 'colors'), 'indexedColors'), 'rgbColor').forEach((c, i) =>
    paleta.set(i, (c.getAttribute('rgb') ?? 'FF000000').slice(-6)),
  )
  const propios = new Map<number, string>()
  for (const nf of hijosDe(hijo(raiz, 'numFmts'), 'numFmt')) {
    propios.set(Number(nf.getAttribute('numFmtId')), nf.getAttribute('formatCode') ?? 'General')
  }
  const fuentes = hijosDe(hijo(raiz, 'fonts'), 'font').map((f) => leerFuente(f, tema, paleta))
  const rellenos = hijosDe(hijo(raiz, 'fills'), 'fill').map((f) => {
    const patron = hijo(f, 'patternFill')
    // Solo el relleno sólido (las plantillas no usan tramas ni degradados).
    if (patron?.getAttribute('patternType') !== 'solid') return null
    return (
      leerColor(hijo(patron, 'fgColor'), tema, paleta) ??
      leerColor(hijo(patron, 'bgColor'), tema, paleta)
    )
  })
  const bordes = hijosDe(hijo(raiz, 'borders'), 'border').map((b) => leerBorde(b, tema, paleta))
  const formatos = hijosDe(hijo(raiz, 'cellXfs'), 'xf').map((xf): FormatoCelda => {
    const alineacion = hijo(xf, 'alignment')
    return {
      codigoNumero: codigoDeFormato(Number(xf.getAttribute('numFmtId') ?? 0), propios),
      fuente: Number(xf.getAttribute('fontId') ?? 0),
      relleno: Number(xf.getAttribute('fillId') ?? 0),
      borde: Number(xf.getAttribute('borderId') ?? 0),
      horizontal: alineacion?.getAttribute('horizontal') ?? null,
      vertical: alineacion?.getAttribute('vertical') ?? null,
      ajustarTexto: verdadero(alineacion?.getAttribute('wrapText')),
      reducir: verdadero(alineacion?.getAttribute('shrinkToFit')),
      aplicaFuente: xf.getAttribute('applyFont') === '1',
    }
  })
  const diferenciales = hijosDe(hijo(raiz, 'dxfs'), 'dxf').map((d) =>
    leerDiferencial(d, tema, paleta),
  )
  return { formatos, fuentes, rellenos, bordes, diferenciales }
}
