/**
 * Formato condicional para el PDF (Fase 7.2, ADR-0011): evalúa las reglas de una hoja sobre los
 * valores guardados y combina los formatos que se cumplen, por prioridad, como Excel. Soporta
 * las reglas que usan las plantillas de la compañía:
 *
 * - «Valor de la celda» (cellIs): mayor, menor, igual, entre…, contra un número, un texto o una
 *   celda (p. ej. HORAS: día de más de 7 h en rojo oscuro).
 * - Fórmula de comparación `B10="V"`, `B$8="dom"` (letras de PROGRAMACIÓN, domingos).
 * - Fórmula `MATCH(B$9,'LISTA '!$B$2:$B$18,0)>0` (festivos en rojo).
 *
 * Una fórmula distinta no se evalúa (no aplica su formato) y queda en `reglasNoSoportadas`.
 * Prototipo: `XP.cfFor` (solo la primera regla que se cumple; aquí se combinan como Excel).
 */
import { numeroDeColumna } from '@/lib/excel/libroExcel'
import type { BordeCelda, FormatoDiferencial } from './estilosLibro'
import {
  claveDeCelda,
  leerRango,
  type HojaLeida,
  type Rango,
  type ReglaCondicional,
  type Valor,
} from './lectorLibro'

/** Valores de rangos de otras hojas: clave "Hoja!B2:B18" (sin $). */
export type RangosExternos = ReadonlyMap<string, readonly Valor[]>

const REF = String.raw`(\$?)([A-Z]{1,3})(\$?)(\d+)`
const LITERAL = String.raw`"((?:[^"]|"")*)"|(-?\d+(?:\.\d+)?(?:E[+-]?\d+)?)|TRUE|FALSE`
const COMPARACION = new RegExp(`^${REF}\\s*(=|<>|>=|<=|>|<)\\s*(?:${LITERAL}|${REF})$`, 'i')
const COINCIDIR = new RegExp(
  String.raw`^(?:MATCH|COINCIDIR)\(\s*${REF}\s*[,;]\s*'?((?:[^'!]|'')+)'?!(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)\s*[,;]\s*0\s*\)\s*>\s*0$`,
  'i',
)

/** Referencias a otras hojas que necesitan las reglas de la hoja (para cargarlas antes). */
export function rangosExternosDe(hoja: HojaLeida): { hoja: string; rango: Rango; clave: string }[] {
  const lista = new Map<string, { hoja: string; rango: Rango; clave: string }>()
  for (const bloque of hoja.condicionales) {
    for (const regla of bloque.reglas) {
      const m = COINCIDIR.exec((regla.formulas[0] ?? '').trim())
      if (!m) continue
      const nombre = m[5].replace(/''/g, "'")
      const ref = m[6].replace(/\$/g, '')
      const clave = `${nombre}!${ref}`
      lista.set(clave, { hoja: nombre, rango: leerRango(ref), clave })
    }
  }
  return [...lista.values()]
}

const tipoDeValor = (v: Valor): number =>
  typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : typeof v === 'boolean' ? 2 : -1

/**
 * Comparación de Excel: las celdas vacías valen 0 contra un número y "" contra un texto; los
 * números van antes que los textos y los textos antes que VERDADERO/FALSO; los textos sin
 * distinguir mayúsculas.
 */
function comparar(a: Valor, b: Valor): number {
  const x = a === null ? (typeof b === 'string' ? '' : 0) : a
  const y = b === null ? (typeof x === 'string' ? '' : 0) : b
  const tx = tipoDeValor(x)
  const ty = tipoDeValor(y)
  if (tx !== ty) return tx - ty
  if (typeof x === 'string' && typeof y === 'string') {
    return x.localeCompare(y, 'es', { sensitivity: 'base' })
  }
  return Number(x) - Number(y)
}

function cumple(operador: string, a: Valor, b: Valor, c?: Valor): boolean {
  const d = comparar(a, b)
  switch (operador) {
    case '=':
    case 'equal':
      return d === 0
    case '<>':
    case 'notEqual':
      return d !== 0
    case '>':
    case 'greaterThan':
      return d > 0
    case '<':
    case 'lessThan':
      return d < 0
    case '>=':
    case 'greaterThanOrEqual':
      return d >= 0
    case '<=':
    case 'lessThanOrEqual':
      return d <= 0
    case 'between':
      return d >= 0 && comparar(a, c ?? null) <= 0
    case 'notBetween':
      return d < 0 || comparar(a, c ?? null) > 0
    default:
      return false
  }
}

export class EvaluadorCondicional {
  private readonly hoja: HojaLeida
  private readonly externos: RangosExternos
  /** Fórmulas que no se pudieron evaluar (sin repetir). */
  readonly reglasNoSoportadas = new Set<string>()

  constructor(hoja: HojaLeida, externos: RangosExternos = new Map()) {
    this.hoja = hoja
    this.externos = externos
  }

  private valor(fila: number, columna: number): Valor {
    return this.hoja.celdas.get(claveDeCelda(fila, columna))?.valor ?? null
  }

  /** Celda de una referencia relativa a la esquina del rango de la regla, movida a (fila, col). */
  private celda(
    m: string[],
    i: number,
    origen: { fila: number; columna: number },
    destino: { fila: number; columna: number },
  ): Valor {
    const columna = numeroDeColumna(m[i + 1].toUpperCase())
    const fila = Number(m[i + 3])
    const c = m[i] === '$' ? columna : columna + destino.columna - origen.columna
    const r = m[i + 2] === '$' ? fila : fila + destino.fila - origen.fila
    return this.valor(r, c)
  }

  private literal(texto: string): Valor {
    const t = texto.trim()
    if (/^".*"$/s.test(t)) return t.slice(1, -1).replace(/""/g, '"')
    if (/^true$/i.test(t)) return true
    if (/^false$/i.test(t)) return false
    if (t !== '' && !Number.isNaN(Number(t))) return Number(t)
    const ref = new RegExp(`^${REF}$`, 'i').exec(t)
    return ref ? null : t
  }

  private operando(
    formula: string,
    origen: { fila: number; columna: number },
    destino: { fila: number; columna: number },
  ): Valor {
    const ref = new RegExp(`^${REF}$`, 'i').exec(formula.trim())
    return ref ? this.celda(ref, 1, origen, destino) : this.literal(formula)
  }

  private seCumple(
    regla: ReglaCondicional,
    valor: Valor,
    origen: { fila: number; columna: number },
    destino: { fila: number; columna: number },
  ): boolean {
    if (regla.tipo === 'cellIs') {
      const [a, b] = regla.formulas.map((f) => this.operando(f, origen, destino))
      return cumple(regla.operador ?? '', valor, a ?? null, b)
    }
    if (regla.tipo === 'expression') {
      const formula = (regla.formulas[0] ?? '').trim()
      const comparacion = COMPARACION.exec(formula)
      if (comparacion) {
        const izquierda = this.celda(comparacion, 1, origen, destino)
        // Grupos: 1–4 celda, 5 operador, 6 texto, 7 número, 8–11 otra celda (si no, TRUE/FALSE).
        const derecha =
          comparacion[6] !== undefined
            ? comparacion[6].replace(/""/g, '"')
            : comparacion[7] !== undefined
              ? Number(comparacion[7])
              : comparacion[9] !== undefined
                ? this.celda(comparacion, 8, origen, destino)
                : /true\s*$/i.test(formula)
        return cumple(comparacion[5], izquierda, derecha)
      }
      const coincidir = COINCIDIR.exec(formula)
      if (coincidir) {
        const buscado = this.celda(coincidir, 1, origen, destino)
        if (buscado === null || buscado === '') return false
        const nombre = coincidir[5].replace(/''/g, "'")
        const lista = this.externos.get(`${nombre}!${coincidir[6].replace(/\$/g, '')}`) ?? []
        return lista.some((v) => v !== null && comparar(buscado, v) === 0)
      }
      this.reglasNoSoportadas.add(formula)
      return false
    }
    this.reglasNoSoportadas.add(`${regla.tipo}: ${regla.formulas.join('; ')}`)
    return false
  }

  /**
   * Formato que agregan las reglas que se cumplen en la celda (o null). Por prioridad: la más
   * prioritaria pone cada propiedad; «Detener si es verdad» corta las siguientes.
   */
  formato(fila: number, columna: number): FormatoDiferencial | null {
    const valor = this.valor(fila, columna)
    const aplicables: { regla: ReglaCondicional; origen: { fila: number; columna: number } }[] = []
    for (const bloque of this.hoja.condicionales) {
      if (
        !bloque.rangos.some(
          (r) => fila >= r.r1 && fila <= r.r2 && columna >= r.c1 && columna <= r.c2,
        )
      ) {
        continue
      }
      const primero = bloque.rangos[0]
      const origen = { fila: primero.r1, columna: primero.c1 }
      for (const regla of bloque.reglas) aplicables.push({ regla, origen })
    }
    if (aplicables.length === 0) return null
    aplicables.sort((a, b) => a.regla.prioridad - b.regla.prioridad)
    let resultado: FormatoDiferencial | null = null
    for (const { regla, origen } of aplicables) {
      if (!this.seCumple(regla, valor, origen, { fila, columna })) continue
      resultado = combinar(resultado, regla.formato)
      if (regla.detener) break
    }
    return resultado
  }
}

/** Agrega a `actual` lo que define `nuevo` y `actual` todavía no tiene. */
export function combinar(
  actual: FormatoDiferencial | null,
  nuevo: FormatoDiferencial,
): FormatoDiferencial {
  if (!actual) return { ...nuevo, borde: { ...nuevo.borde } }
  const borde: BordeCelda = { ...nuevo.borde, ...actual.borde }
  return {
    colorLetra: actual.colorLetra ?? nuevo.colorLetra,
    negrita: actual.negrita ?? nuevo.negrita,
    cursiva: actual.cursiva ?? nuevo.cursiva,
    relleno: actual.relleno ?? nuevo.relleno,
    borde,
  }
}
