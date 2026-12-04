import { formatearDuracion } from '@/domain/tiempos'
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
