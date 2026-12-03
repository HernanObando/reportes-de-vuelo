/**
 * Límites de horas por tripulante y nivel de fatiga (ADR-0002, decisiones 2 y 3; ADR-0003).
 *
 * DIFERENCIAS INTENCIONALES CON EL PROTOTIPO (decisiones confirmadas por Darío):
 * - Panel de horas (`hCls`, línea 619): ámbar desde el 80 %. Ahora ámbar desde el 50 %,
 *   igual que el nivel de fatiga: un solo criterio verde < 50 %, ámbar 50–99 %, rojo ≥ 100 %.
 * - Nivel de fatiga del Excel (`fatiga`, línea 494): solo día (el día máximo del mes),
 *   quincenas y mes. Ahora incluye también trimestre y año: los 5 límites.
 * - Los límites se expresan en minutos enteros (antes también; aquí con nombres claros).
 */
import type { AcumuladosHoras } from './horas'

/** Límites en minutos: día 9 h, quincena 50 h, mes 90 h, trimestre 270 h, año 1000 h. */
export const LIMITES_MIN = {
  dia: 9 * 60,
  quincena: 50 * 60,
  mes: 90 * 60,
  trimestre: 270 * 60,
  anio: 1000 * 60,
} as const satisfies Record<keyof AcumuladosHoras, number>

export type PeriodoLimite = keyof typeof LIMITES_MIN

/** Orden de evaluación y de desempate del nivel de fatiga. */
export const PERIODOS: readonly PeriodoLimite[] = ['dia', 'quincena', 'mes', 'trimestre', 'anio']

/** Porcentaje desde el que el estado es ámbar. */
export const UMBRAL_AMBAR_PORCENTAJE = 50
/** Porcentaje desde el que el estado es rojo (límite alcanzado). */
export const UMBRAL_ROJO_PORCENTAJE = 100

export type EstadoLimite = 'verde' | 'ambar' | 'rojo'

export interface EvaluacionLimite {
  periodo: PeriodoLimite
  usadoMin: number
  limiteMin: number
  /** Porcentaje sin redondear (usado / límite × 100). */
  porcentaje: number
  estado: EstadoLimite
}

export type NivelFatiga = EvaluacionLimite

/**
 * Estado de un uso frente a su límite: verde < 50 %, ámbar ≥ 50 % y < 100 %, rojo ≥ 100 %.
 * Se compara con enteros (sin redondeos de coma flotante): exactamente 50 % es ámbar y
 * exactamente 100 % es rojo.
 */
export function estadoDeUso(usadoMin: number, limiteMin: number): EstadoLimite {
  if (usadoMin * 100 >= limiteMin * UMBRAL_ROJO_PORCENTAJE) return 'rojo'
  if (usadoMin * 100 >= limiteMin * UMBRAL_AMBAR_PORCENTAJE) return 'ambar'
  return 'verde'
}

export function evaluarLimite(
  periodo: PeriodoLimite,
  usadoMin: number,
  limiteMin: number = LIMITES_MIN[periodo],
): EvaluacionLimite {
  return {
    periodo,
    usadoMin,
    limiteMin,
    porcentaje: (usadoMin / limiteMin) * 100,
    estado: estadoDeUso(usadoMin, limiteMin),
  }
}

/** Evaluación de los 5 límites, en el orden de PERIODOS. */
export function evaluarLimites(acumulados: AcumuladosHoras): EvaluacionLimite[] {
  return PERIODOS.map((periodo) => evaluarLimite(periodo, acumulados[periodo]))
}

/**
 * Nivel de fatiga general: el límite más exigido (mayor proporción usada) entre los
 * evaluados, con su estado y porcentaje. Comparación exacta entre fracciones; si hay
 * empate gana el primero en el orden de PERIODOS.
 */
export function nivelDeFatiga(evaluaciones: readonly EvaluacionLimite[]): NivelFatiga {
  if (evaluaciones.length === 0) throw new RangeError('No hay límites que evaluar.')
  return evaluaciones.reduce((mayor, e) =>
    e.usadoMin * mayor.limiteMin > mayor.usadoMin * e.limiteMin ? e : mayor,
  )
}
