/**
 * Combustible de un vuelo: densidades, conversión lb ↔ gal, consumo, validaciones y
 * combustible tanqueado del mes por aeronave. Reglas del prototipo (DENS, num, cbNorm,
 * cbCalc, cbRead y fuelMes de docs/legacy/reportes_vuelo.html) y ADR-0004.
 */

/** Densidades en lb/gal. Prototipo `DENS` (l. 429): Jet A1 6.7, AVGAS 6. */
export const DENSIDAD_LB_POR_GAL = { jet_a1: 6.7, avgas: 6 } as const

export type TipoCombustible = keyof typeof DENSIDAD_LB_POR_GAL
export type UnidadCombustible = 'lb' | 'gal'

export interface CantidadCombustible {
  valor: number
  unidad: UnidadCombustible
}

/** Datos de combustible de un vuelo, como se guardan en la tabla vuelos. */
export interface DatosCombustible {
  tipo: TipoCombustible | null
  /** Opcional. */
  tanqueado: CantidadCombustible | null
  /** Total en la aeronave. */
  total: CantidadCombustible | null
  remanente: CantidadCombustible | null
}

/** Tolerancia del prototipo al comparar libras (cbRead / cbSum: `+1e-9`). */
const TOLERANCIA_LB = 1e-9

/** Cantidad en libras (los galones se multiplican por la densidad). */
export function aLibras(cantidad: CantidadCombustible, tipo: TipoCombustible): number {
  return cantidad.unidad === 'gal' ? cantidad.valor * DENSIDAD_LB_POR_GAL[tipo] : cantidad.valor
}

/** Libras → galones con la densidad del tipo. */
export function librasAGalones(libras: number, tipo: TipoCombustible): number {
  return libras / DENSIDAD_LB_POR_GAL[tipo]
}

export interface CalculoCombustible {
  tanqueadoLb: number | null
  totalLb: number
  remanenteLb: number
  /** Consumido (usado) = total en la aeronave − remanente. */
  consumidoLb: number
  tanqueadoGal: number | null
  totalGal: number
  remanenteGal: number
  consumidoGal: number
  /** Combustible antes de tanquear = total − tanqueado. */
  antesDeTanquearLb: number | null
}

/**
 * Cálculo en lb y gal, como `cbCalc` (l. 433). null si falta el tipo, el total o el
 * remanente (no se puede calcular).
 */
export function calcularCombustible(datos: DatosCombustible): CalculoCombustible | null {
  const { tipo, tanqueado, total, remanente } = datos
  if (!tipo || !total || !remanente) return null
  const tanqueadoLb = tanqueado ? aLibras(tanqueado, tipo) : null
  const totalLb = aLibras(total, tipo)
  const remanenteLb = aLibras(remanente, tipo)
  return {
    tanqueadoLb,
    totalLb,
    remanenteLb,
    consumidoLb: totalLb - remanenteLb,
    tanqueadoGal: tanqueadoLb === null ? null : librasAGalones(tanqueadoLb, tipo),
    totalGal: librasAGalones(totalLb, tipo),
    remanenteGal: librasAGalones(remanenteLb, tipo),
    consumidoGal: librasAGalones(totalLb - remanenteLb, tipo),
    antesDeTanquearLb: tanqueadoLb === null ? null : totalLb - tanqueadoLb,
  }
}

/**
 * Lee un número escrito por el usuario, como `num` (l. 430): acepta coma decimal; vacío =
 * null; negativo o no numérico = 'invalido'.
 */
export function leerNumeroCombustible(
  texto: string | null | undefined,
): number | null | 'invalido' {
  const limpio = String(texto ?? '')
    .trim()
    .replace(',', '.')
  if (limpio === '') return null
  const n = Number(limpio)
  return Number.isFinite(n) && n >= 0 ? n : 'invalido'
}

export interface EntradaCantidad {
  texto: string
  unidad: UnidadCombustible
}

export interface EntradaCombustible {
  tipo: TipoCombustible | null
  tanqueado: EntradaCantidad
  total: EntradaCantidad
  remanente: EntradaCantidad
}

export type ErrorCombustible =
  /** Hay valores pero no tipo. "Combustible: seleccione el tipo (Jet A1 o AVGAS)." */
  | 'tipo_requerido'
  /** Falta total o remanente, o algún valor no es un número ≥ 0. */
  | 'total_y_remanente_requeridos'
  /** "El remanente no puede superar el total en la aeronave." */
  | 'remanente_supera_total'
  /** "Lo tanqueado no puede superar el total en la aeronave." */
  | 'tanqueado_supera_total'

export type ResultadoCombustible =
  { ok: true; datos: DatosCombustible | null } | { ok: false; error: ErrorCombustible }

/**
 * Validación del formulario de combustible, como `cbRead` (l. 441–445), en el mismo
 * orden. Todo vacío y sin tipo = sin datos de combustible (válido, `datos` null).
 */
export function validarCombustible(entrada: EntradaCombustible): ResultadoCombustible {
  const leer = (e: EntradaCantidad) => {
    const v = leerNumeroCombustible(e.texto)
    return v === null ? null : { valor: v, unidad: e.unidad }
  }
  const t = leer(entrada.tanqueado)
  const a = leer(entrada.total)
  const r = leer(entrada.remanente)
  if (!entrada.tipo && !t && !a && !r) return { ok: true, datos: null }
  if (!entrada.tipo) return { ok: false, error: 'tipo_requerido' }
  if (!a || !r || [t, a, r].some((x) => x !== null && x.valor === 'invalido')) {
    return { ok: false, error: 'total_y_remanente_requeridos' }
  }
  const datos: DatosCombustible = {
    tipo: entrada.tipo,
    tanqueado: t as CantidadCombustible | null,
    total: a as CantidadCombustible,
    remanente: r as CantidadCombustible,
  }
  const c = calcularCombustible(datos) as CalculoCombustible
  if (c.remanenteLb > c.totalLb + TOLERANCIA_LB)
    return { ok: false, error: 'remanente_supera_total' }
  if (c.tanqueadoLb !== null && c.tanqueadoLb > c.totalLb + TOLERANCIA_LB) {
    return { ok: false, error: 'tanqueado_supera_total' }
  }
  return { ok: true, datos }
}

/** Formato del prototipo para el campo `cb` de un vuelo (para la migración). */
export interface CombustiblePrototipo {
  tipo?: string
  t?: { v: number; u: string } | number | null
  a?: { v: number; u: string } | null
  r?: { v: number; u: string } | number | null
  u?: string
}

const TIPO_DESDE_PROTOTIPO: Record<string, TipoCombustible> = { 'Jet A1': 'jet_a1', AVGAS: 'avgas' }

function cantidadDesdePrototipo(x: { v: number; u: string } | null | undefined) {
  return x ? { valor: x.v, unidad: (x.u === 'gal' ? 'gal' : 'lb') as UnidadCombustible } : null
}

/**
 * Convierte el `cb` del prototipo, como `cbNorm` (l. 432). El formato antiguo
 * `{tipo, t, r, u}` (t = total, una sola unidad) pasa a total y remanente sin tanqueado.
 */
export function combustibleDesdePrototipo(
  cb: CombustiblePrototipo | null | undefined,
): DatosCombustible | null {
  if (!cb) return null
  const tipo = cb.tipo ? (TIPO_DESDE_PROTOTIPO[cb.tipo] ?? null) : null
  if (typeof cb.t === 'number') {
    const unidad = cb.u ?? 'lb'
    return {
      tipo,
      tanqueado: null,
      total: cantidadDesdePrototipo({ v: cb.t, u: unidad }),
      remanente: cantidadDesdePrototipo({ v: cb.r as number, u: unidad }),
    }
  }
  return {
    tipo,
    tanqueado: cantidadDesdePrototipo(cb.t),
    total: cantidadDesdePrototipo(cb.a),
    remanente: cantidadDesdePrototipo(cb.r as { v: number; u: string } | null | undefined),
  }
}

export interface AeronaveCombustible {
  id: string
  matricula: string
  modelo: string | null
}

export interface VueloCombustible {
  aeronaveId: string
  fecha: string
  combustible: DatosCombustible | null
}

export interface TanqueadoAeronave {
  aeronaveId: string
  matricula: string
  modelo: string
  vuelos: number
  libras: number
  galones: number
}

export interface TanqueadoDelMes {
  /** Una fila por aeronave (incluidas las que no tanquearon), ordenadas por matrícula. */
  filas: TanqueadoAeronave[]
  /** Vuelos con tanqueado en galones sin tipo de combustible: no se pueden sumar. */
  vuelosEnGalonesSinTipo: number
  total: { vuelos: number; libras: number; galones: number }
}

/**
 * Combustible tanqueado del mes por aeronave, como `fuelMes` (l. 448–451).
 * - Solo cuentan los vuelos del mes con tanqueado mayor que 0.
 * - En galones sin tipo: no se suma y se cuenta aparte.
 * - En libras sin tipo: se suma a las libras pero no a los galones (como el prototipo).
 */
export function tanqueadoDelMes(
  aeronaves: readonly AeronaveCombustible[],
  vuelos: readonly VueloCombustible[],
  anioMes: string,
): TanqueadoDelMes {
  const filas = new Map<string, TanqueadoAeronave>()
  for (const a of aeronaves) {
    filas.set(a.id, {
      aeronaveId: a.id,
      matricula: a.matricula,
      modelo: a.modelo ?? '',
      vuelos: 0,
      libras: 0,
      galones: 0,
    })
  }
  let vuelosEnGalonesSinTipo = 0
  for (const v of vuelos) {
    if (!v.fecha.startsWith(anioMes)) continue
    const c = v.combustible
    if (!c || !c.tanqueado || !(c.tanqueado.valor > 0)) continue
    let libras: number
    if (c.tanqueado.unidad === 'gal') {
      if (!c.tipo) {
        vuelosEnGalonesSinTipo++
        continue
      }
      libras = aLibras(c.tanqueado, c.tipo)
    } else {
      libras = c.tanqueado.valor
    }
    let fila = filas.get(v.aeronaveId)
    if (!fila) {
      fila = {
        aeronaveId: v.aeronaveId,
        matricula: v.aeronaveId,
        modelo: '',
        vuelos: 0,
        libras: 0,
        galones: 0,
      }
      filas.set(v.aeronaveId, fila)
    }
    fila.vuelos++
    fila.libras += libras
    fila.galones += c.tipo ? librasAGalones(libras, c.tipo) : 0
  }
  const ordenadas = [...filas.values()].sort((a, b) => a.matricula.localeCompare(b.matricula, 'es'))
  return {
    filas: ordenadas,
    vuelosEnGalonesSinTipo,
    total: ordenadas.reduce(
      (t, f) => ({
        vuelos: t.vuelos + f.vuelos,
        libras: t.libras + f.libras,
        galones: t.galones + f.galones,
      }),
      { vuelos: 0, libras: 0, galones: 0 },
    ),
  }
}
