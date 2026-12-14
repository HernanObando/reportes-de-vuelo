/**
 * Indicadores del mes para Dirección (Fase 9.2b, paridad F1): vuelos y tiempos del mes,
 * tripulantes que llegaron a ámbar o rojo y aeronaves con el servicio próximo o vencido.
 * Las horas se evalúan con las mismas reglas de horas.ts y limites.ts. Vuelos externos (Fase
 * 9.3b, decisión de Darío, 14-dic-2026): no entran en los vuelos y tiempos del mes (solo
 * compañía), pero sí en los tripulantes en alerta (fatiga), como en Control de horas.
 */
import {
  acumularHoras,
  diasDelMes,
  registrosDeHoras,
  type HorasImportadasDia,
  type VueloParaHoras,
} from './horas'
import { evaluarLimites, nivelDeFatiga, type EstadoLimite } from './limites'
import type { EstadoMantenimiento } from './mantenimiento'
import type { VueloParaPanel } from './panelHoras'

export interface TotalesDelMes {
  vuelos: number
  tiempoTotalMin: number
  tiempoVueloMin: number
}

export function totalesDelMes(vuelos: readonly VueloParaPanel[], anioMes: string): TotalesDelMes {
  const delMes = vuelos.filter((v) => v.fecha.startsWith(`${anioMes}-`))
  return {
    vuelos: delMes.length,
    tiempoTotalMin: delMes.reduce((total, v) => total + v.tiempoTotalMin, 0),
    tiempoVueloMin: delMes.reduce((total, v) => total + v.tiempoVueloMin, 0),
  }
}

/**
 * Última fecha que se evalúa de un mes: hoy si es el mes en curso; si no, su último día.
 */
export function corteDelMes(anioMes: string, hoy: string): string {
  if (hoy.startsWith(`${anioMes}-`)) return hoy
  return `${anioMes}-${String(diasDelMes(anioMes)).padStart(2, '0')}`
}

/**
 * Peor estado de un tripulante en el mes (decisión de Darío): se evalúan los 5 límites en
 * cada día con horas hasta el corte, y en el corte, con lo acumulado hasta ese día.
 */
export function peorEstadoDelMes(
  tripulanteId: string,
  vuelos: readonly VueloParaHoras[],
  importadas: readonly HorasImportadasDia[],
  anioMes: string,
  corte: string,
): EstadoLimite {
  const registros = registrosDeHoras(tripulanteId, vuelos, importadas)
  const fechas = new Set([
    corte,
    ...registros.map((r) => r.fecha).filter((f) => f.startsWith(`${anioMes}-`) && f <= corte),
  ])
  let peor: EstadoLimite = 'verde'
  for (const referencia of fechas) {
    const hasta = registros.filter((r) => r.fecha <= referencia)
    const { estado } = nivelDeFatiga(evaluarLimites(acumularHoras(hasta, referencia)))
    if (estado === 'rojo') return 'rojo'
    if (estado === 'ambar') peor = 'ambar'
  }
  return peor
}

/** Cuántos tripulantes tuvieron como peor estado del mes el ámbar y cuántos el rojo. */
export function tripulantesEnAlerta(
  tripulanteIds: readonly string[],
  vuelos: readonly VueloParaHoras[],
  importadas: readonly HorasImportadasDia[],
  anioMes: string,
  hoy: string,
): { ambar: number; rojo: number } {
  const corte = corteDelMes(anioMes, hoy)
  const estados = tripulanteIds.map((id) =>
    peorEstadoDelMes(id, vuelos, importadas, anioMes, corte),
  )
  return {
    ambar: estados.filter((e) => e === 'ambar').length,
    rojo: estados.filter((e) => e === 'rojo').length,
  }
}

/** Aeronaves con el servicio próximo (ámbar) y vencido (rojo). */
export function aeronavesPorServicio(estados: readonly EstadoMantenimiento[]): {
  proximo: number
  vencido: number
} {
  return {
    proximo: estados.filter((e) => e === 'ambar').length,
    vencido: estados.filter((e) => e === 'rojo').length,
  }
}
