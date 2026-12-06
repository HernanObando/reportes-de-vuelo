/**
 * Estadísticas de Dirección (Fase 8.1, ADR-0013): comparación de los últimos meses y «Detalle ·
 * mes» por tripulante. Las cifras del mes (indicadores y tablas por aeronave y tipo de vuelo)
 * son las de la carta estadística: `estadisticaDelMes` de ./cartas. Prototipo: `xv.est` y
 * `statsMes`. Todo en minutos enteros; las fechas son de calendario en hora de Colombia.
 */
import { estadisticaDelMes, type VueloParaEstadistica } from './cartas'
import {
  diasDelMes,
  minutosPorDia,
  quincenasDelMes,
  registrosDeHoras,
  type HorasImportadasDia,
  type VueloParaHoras,
} from './horas'

/** Cuántos meses compara la gráfica (el mes elegido y los 11 anteriores). */
export const MESES_DE_COMPARACION = 12

/** Meses "AAAA-MM" que terminan en `anioMes`, del más antiguo al más reciente. */
export function mesesHasta(anioMes: string, cantidad = MESES_DE_COMPARACION): string[] {
  diasDelMes(anioMes) // valida el formato del mes
  const indiceFinal = Number(anioMes.slice(0, 4)) * 12 + Number(anioMes.slice(5, 7)) - 1
  return Array.from({ length: cantidad }, (_, i) => {
    const indice = indiceFinal - (cantidad - 1 - i)
    return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`
  })
}

/** Primer día del mes más antiguo de la comparación ("AAAA-MM-01"). */
export const inicioDeLaComparacion = (anioMes: string, cantidad = MESES_DE_COMPARACION): string =>
  `${mesesHasta(anioMes, cantidad)[0]}-01`

export interface MesComparado {
  anioMes: string
  vuelos: number
  tiempoTotalMin: number
  tiempoVueloMin: number
}

/** Vuelos y tiempos de cada uno de los últimos meses (los meses sin vuelos salen en cero). */
export function comparacionDeMeses(
  vuelos: readonly VueloParaEstadistica[],
  anioMes: string,
  cantidad = MESES_DE_COMPARACION,
): MesComparado[] {
  const vacio = { aeronaves: new Map<string, string>(), tripulantes: new Map<string, string>() }
  return mesesHasta(anioMes, cantidad).map((mes) => {
    const e = estadisticaDelMes(vuelos, mes, vacio)
    return {
      anioMes: mes,
      vuelos: e.vuelos,
      tiempoTotalMin: e.tiempoTotalMin,
      tiempoVueloMin: e.tiempoVueloMin,
    }
  })
}

/** Valor máximo de una serie para escalar las barras (nunca menos de 1: evita dividir por 0). */
export const maximoDeSerie = (valores: readonly number[]): number => Math.max(1, ...valores)

export interface TripulanteParaDetalle {
  id: string
  nombre: string
}

/** Una fila de «Detalle · mes». */
export interface FilaDeDetalle {
  id: string
  nombre: string
  quincena1Min: number
  quincena2Min: number
  mesMin: number
  /** Vuelos del mes como piloto o copiloto. */
  vuelos: number
  /** Días distintos del mes con al menos un vuelo. */
  diasDeVuelo: number
}

/**
 * «Detalle · mes» por tripulante: horas por quincena (1 = días 1–15, 2 = 16 a fin de mes) y del
 * mes en TIEMPO TOTAL (con las horas importadas de Excel solo en los meses sin vuelos, como el
 * resto de la app), vuelos y días de vuelo. Sin columnas de descanso ni día libre (decisión de
 * Darío: eso se ve en la programación cumplida). Solo quienes tienen horas o vuelos en el mes,
 * por nombre.
 */
export function detalleDelMes(
  tripulantes: readonly TripulanteParaDetalle[],
  vuelos: readonly VueloParaHoras[],
  importadas: readonly HorasImportadasDia[],
  anioMes: string,
): FilaDeDetalle[] {
  const delMes = vuelos.filter((v) => v.fecha.startsWith(`${anioMes}-`))
  const filas: FilaDeDetalle[] = []
  for (const t of tripulantes) {
    const propios = delMes.filter((v) => v.pilotoId === t.id || v.copilotoId === t.id)
    const dias = minutosPorDia(registrosDeHoras(t.id, vuelos, importadas), anioMes)
    const mesMin = dias.reduce((suma, m) => suma + m, 0)
    if (mesMin === 0 && propios.length === 0) continue
    const [quincena1Min, quincena2Min] = quincenasDelMes(dias)
    filas.push({
      id: t.id,
      nombre: t.nombre,
      quincena1Min,
      quincena2Min,
      mesMin,
      vuelos: propios.length,
      diasDeVuelo: new Set(propios.map((v) => v.fecha)).size,
    })
  }
  return filas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))
}
