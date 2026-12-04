import type { EstadoLimite, EvaluacionLimite, PeriodoLimite } from '@/domain/limites'
import { formatearDuracion } from '@/domain/tiempos'
import type { RangoFechas } from '@/domain/panelHoras'
import { fechaParaMostrar } from '@/shared/utils/fechas'

export const ETIQUETA_PERIODO: Record<PeriodoLimite, string> = {
  dia: 'Día',
  quincena: 'Quincena',
  mes: 'Mes',
  trimestre: 'Trimestre',
  anio: 'Año',
}

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]

/** "2026-03" → "Marzo". */
export function nombreDelMes(anioMes: string): string {
  return MESES[Number(anioMes.slice(5, 7)) - 1] ?? anioMes
}

export const porcentajeEntero = (e: Pick<EvaluacionLimite, 'porcentaje'>): number =>
  Math.floor(e.porcentaje)

/** "45:00 de 90:00 h (50 %)". */
export function textoUso(e: EvaluacionLimite): string {
  return `${formatearDuracion(e.usadoMin)} de ${formatearDuracion(e.limiteMin)} h (${porcentajeEntero(e)} %)`
}

/** Estado con palabras, para no depender del color. */
export function textoEstado(e: EvaluacionLimite): string {
  if (e.estado === 'rojo') {
    return e.usadoMin > e.limiteMin
      ? `Límite excedido por ${formatearDuracion(e.usadoMin - e.limiteMin)}`
      : 'Límite alcanzado'
  }
  if (e.estado === 'ambar') return `Atención: ${porcentajeEntero(e)} % del límite`
  return `Normal: disponible ${formatearDuracion(e.limiteMin - e.usadoMin)}`
}

export const PALABRA_ESTADO: Record<EstadoLimite, string> = {
  verde: 'Verde',
  ambar: 'Ámbar',
  rojo: 'Rojo',
}

/** Nivel de fatiga general: "Rojo · Mes 100 %". */
export function textoNivel(nivel: EvaluacionLimite): string {
  return `${PALABRA_ESTADO[nivel.estado]} · ${ETIQUETA_PERIODO[nivel.periodo]} ${porcentajeEntero(nivel)} %`
}

export function textoRango({ desde, hasta }: RangoFechas): string {
  return desde === hasta
    ? fechaParaMostrar(desde)
    : `${fechaParaMostrar(desde)} al ${fechaParaMostrar(hasta)}`
}
