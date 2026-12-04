import { calcularCombustible, type DatosCombustible } from '@/domain/combustible'
import { formatearDuracion } from '@/domain/tiempos'
import { TIPOS_VUELO, type DatosVuelo } from '../types'
import type { EvaluacionLimite, PeriodoLimite } from '@/domain/limites'

const ETIQUETA_PERIODO: Record<PeriodoLimite, string> = {
  dia: 'del día',
  quincena: 'de la quincena',
  mes: 'del mes',
  trimestre: 'del trimestre',
  anio: 'del año',
}

/** "alcanzaría el límite de la quincena: 50:00 de 50:00 h (100 %)". */
export function textoLimite(e: EvaluacionLimite): string {
  const verbo = e.usadoMin > e.limiteMin ? 'superaría' : 'alcanzaría'
  return `${verbo} el límite ${ETIQUETA_PERIODO[e.periodo]}: ${formatearDuracion(e.usadoMin)} de ${formatearDuracion(e.limiteMin)} h (${Math.floor(e.porcentaje)} %).`
}

/** "180 lb · 26,9 gal". */
export function formatoCombustible(libras: number, galones: number): string {
  const f = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 1 })
  return `${f(libras)} lb · ${f(galones)} gal`
}

/** "1430" → "14:30": inserta los dos puntos al escribir y deja solo dígitos (como `fmt` del prototipo). */
export function formatearHoraEscrita(texto: string): string {
  const digitos = texto.replace(/\D/g, '').slice(0, 4)
  return digitos.length <= 2 ? digitos : `${digitos.slice(0, 2)}:${digitos.slice(2)}`
}

/** Nota ámbar: "Ana Rojas llegaría al 55 % del límite del día (5:00 de 9:00 h)." */
export function textoNotaCercana(nombre: string, e: EvaluacionLimite): string {
  return `${nombre} llegaría al ${Math.floor(e.porcentaje)} % del límite ${ETIQUETA_PERIODO[e.periodo]} (${formatearDuracion(e.usadoMin)} de ${formatearDuracion(e.limiteMin)} h).`
}

/** "Ferry", "Survey"… o "Otro: texto". */
export function etiquetaTipoVuelo(v: Pick<DatosVuelo, 'tipoVuelo' | 'tipoVueloOtro'>): string {
  const base = TIPOS_VUELO.find((t) => t.valor === v.tipoVuelo)?.etiqueta ?? v.tipoVuelo
  return v.tipoVuelo === 'otro' && v.tipoVueloOtro ? `Otro: ${v.tipoVueloOtro}` : base
}

/** "Visual 1:00 · Instrumentos 0:30" o "—". */
export function textoCondiciones(
  v: Pick<DatosVuelo, 'tiempoVisualMin' | 'tiempoInstrumentosMin'>,
): string {
  const partes: string[] = []
  if (v.tiempoVisualMin) partes.push(`Visual ${formatearDuracion(v.tiempoVisualMin)}`)
  if (v.tiempoInstrumentosMin) {
    partes.push(`Instrumentos ${formatearDuracion(v.tiempoInstrumentosMin)}`)
  }
  return partes.length > 0 ? partes.join(' · ') : '—'
}

const ETIQUETA_COMBUSTIBLE = { jet_a1: 'Jet A1', avgas: 'AVGAS' } as const

/** "Jet A1 · consumido 560 lb · 93,3 gal" o "—". */
export function textoCombustible(c: DatosCombustible | null): string {
  if (!c) return '—'
  const calculo = calcularCombustible(c)
  const tipo = c.tipo ? ETIQUETA_COMBUSTIBLE[c.tipo] : 'Sin tipo'
  return calculo
    ? `${tipo} · consumido ${formatoCombustible(calculo.consumidoLb, calculo.consumidoGal)}`
    : tipo
}
