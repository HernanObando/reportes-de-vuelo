/**
 * Mantenimiento de aeronaves: horas totales, horas desde el último servicio, horas para
 * el próximo y estado de alerta. Reglas del prototipo (acHours, la vista de mantenimiento
 * y hmIn de docs/legacy/reportes_vuelo.html) y ADR-0004. Todo en minutos enteros
 * (ADR-0002, decisión 4).
 */

/** Intervalos de servicio permitidos: 50 h y 100 h, en minutos. */
export const INTERVALOS_SERVICIO_MIN = [50 * 60, 100 * 60] as const

/** Ámbar cuando falta menos de esta fracción del intervalo (vista de mantenimiento: `rem < lim*.1`). */
export const FRACCION_AVISO_SERVICIO = 0.1

export interface AeronaveParaMantenimiento {
  horasInicialesMin: number
  /** Horas totales de la aeronave en el último servicio (o al darla de alta). */
  servicioBaseMin: number
  intervaloServicioMin: number
}

export type EstadoMantenimiento = 'verde' | 'ambar' | 'rojo'

export interface SituacionMantenimiento {
  /** Horas totales = horas iniciales + tiempo de VUELO de sus vuelos (como `acHours`). */
  totalMin: number
  desdeServicioMin: number
  /** Minutos para el próximo servicio; negativo si ya está vencido. */
  restanteMin: number
  /** Porcentaje del intervalo usado, tope 100 (barra del prototipo). */
  porcentaje: number
  /** Rojo si está vencido; ámbar si falta menos del 10 % del intervalo; si no, verde. */
  estado: EstadoMantenimiento
}

/**
 * Horas totales de una aeronave = horas iniciales + tiempo de vuelo de sus vuelos (`acHours`,
 * l. 115). `minutosDeVuelo` es la suma del tiempo de vuelo (despegue → aterrizaje).
 */
export function horasTotalesMin(
  aeronave: Pick<AeronaveParaMantenimiento, 'horasInicialesMin'>,
  minutosDeVuelo: number,
): number {
  return aeronave.horasInicialesMin + minutosDeVuelo
}

/**
 * Situación de mantenimiento de una aeronave. `minutosDeVuelo` es la suma del tiempo de
 * vuelo (despegue → aterrizaje) de sus vuelos: el prototipo usa el tiempo de vuelo en
 * `acHours` (l. 115), no el total (decisión confirmada en la Fase 2.2).
 * Vista de mantenimiento (l. 146): desde = total − base; restante = intervalo − desde;
 * rojo si restante < 0; ámbar si restante < 10 % del intervalo.
 */
export function situacionDeMantenimiento(
  aeronave: AeronaveParaMantenimiento,
  minutosDeVuelo: number,
): SituacionMantenimiento {
  const totalMin = horasTotalesMin(aeronave, minutosDeVuelo)
  const desdeServicioMin = totalMin - aeronave.servicioBaseMin
  const limite = aeronave.intervaloServicioMin
  const restanteMin = limite - desdeServicioMin
  // restante < 10 % del límite, comparado con enteros: restante × 10 < límite.
  const estado: EstadoMantenimiento =
    restanteMin < 0 ? 'rojo' : restanteMin * 10 < limite ? 'ambar' : 'verde'
  return {
    totalMin,
    desdeServicioMin,
    restanteMin,
    porcentaje: Math.min(100, (desdeServicioMin / limite) * 100),
    estado,
  }
}

/**
 * Lee horas escritas como "1250:30" (horas sin límite y minutos) o como horas enteras
 * ("1250") y devuelve minutos. Vacío = 0; formato inválido = null. Como `hmIn` (l. 91), que
 * devolvía horas decimales: aquí minutos = horas × 60 (ADR-0002, decisión 4).
 */
export function leerHorasYMinutos(texto: string | null | undefined): number | null {
  const limpio = String(texto ?? '')
    .trim()
    .replace(',', '.')
  if (limpio === '') return 0
  const partes = /^(\d+):([0-5]?\d)$/.exec(limpio)
  if (partes) return Number(partes[1]) * 60 + Number(partes[2])
  return /^\d+$/.test(limpio) ? Number(limpio) * 60 : null
}
