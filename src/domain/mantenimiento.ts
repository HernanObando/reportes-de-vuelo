/**
 * Mantenimiento de aeronaves: horas totales, horas desde el último servicio, horas para
 * el próximo y estado de alerta. Reglas del prototipo (acHours, la vista de mantenimiento
 * y hmIn de docs/legacy/reportes_vuelo.html) y ADR-0004. Todo en minutos enteros
 * (ADR-0002, decisión 4).
 */
import { esFechaValida } from './horas'
import { formatearDuracion } from './tiempos'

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

// --- Servicios realizados (Fase 5.2, ADR-0008) ---

/** Máximo de caracteres de las notas de un servicio (como `maxlength` del prototipo). */
export const MAX_NOTAS_SERVICIO = 1000

/** Lo que hace falta de un servicio para saber cuál es el más reciente. */
export interface ServicioOrdenable {
  /** "AAAA-MM-DD". */
  fecha: string
  /** Momento de creación (ISO): desempata servicios de la misma fecha. */
  creadoEn: string
}

/** Del más reciente al más antiguo: por fecha y, si empatan, por creación. No cambia la lista. */
export function ordenarServicios<T extends ServicioOrdenable>(servicios: readonly T[]): T[] {
  return [...servicios].sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || b.creadoEn.localeCompare(a.creadoEn),
  )
}

/** El servicio más reciente (el que fija la base de servicio de la aeronave) o null. */
export function servicioMasReciente<T extends ServicioOrdenable>(
  servicios: readonly T[],
): T | null {
  return ordenarServicios(servicios)[0] ?? null
}

/**
 * Base de servicio de la aeronave: las horas del servicio más reciente; si no hay ninguno, su
 * base inicial (la anterior a cualquier servicio). Es la misma regla del trigger
 * `recalcular_servicio_base` de la base (migración 20261205163510, ADR-0008).
 */
export function baseDeServicioTrasCambio(
  servicios: readonly (ServicioOrdenable & { horasAeronaveMin: number })[],
  baseInicialMin: number,
): number {
  return servicioMasReciente(servicios)?.horasAeronaveMin ?? baseInicialMin
}

export interface EntradaServicio {
  /** "AAAA-MM-DD" tal como se escribió. */
  fecha: string
  /** "H:MM" (o horas enteras) tal como se escribió. */
  horasTexto: string
  notas: string
  /** Horas totales actuales de la aeronave: el servicio no puede declarar más. */
  totalMin: number
  /** Hoy en Bogotá "AAAA-MM-DD": no se registran servicios del futuro. */
  hoy: string
}

export type CampoServicio = 'fecha' | 'horas' | 'notas'
export type ErroresServicio = Partial<Record<CampoServicio, string>>

export type ResultadoServicio =
  | { ok: true; datos: { fecha: string; horasAeronaveMin: number; notas: string | null } }
  | { ok: false; errores: ErroresServicio }

/** Valida el formulario de servicio y lo convierte a minutos. */
export function validarServicio(entrada: EntradaServicio): ResultadoServicio {
  const errores: ErroresServicio = {}
  if (!esFechaValida(entrada.fecha)) errores.fecha = 'Elige la fecha del servicio.'
  else if (entrada.fecha > entrada.hoy) errores.fecha = 'La fecha del servicio no puede ser futura.'

  const horas = entrada.horasTexto.trim() === '' ? null : leerHorasYMinutos(entrada.horasTexto)
  if (horas === null) {
    errores.horas = 'Escribe las horas de la aeronave en formato H:MM (ej. 1250:30).'
  } else if (horas > entrada.totalMin) {
    errores.horas = `No pueden ser más que las horas totales de la aeronave (${formatearDuracion(entrada.totalMin)}).`
  }

  const notas = entrada.notas.trim()
  if (notas.length > MAX_NOTAS_SERVICIO) {
    errores.notas = `Las notas no pueden pasar de ${MAX_NOTAS_SERVICIO} caracteres.`
  }

  if (Object.keys(errores).length > 0 || horas === null) return { ok: false, errores }
  return {
    ok: true,
    datos: { fecha: entrada.fecha, horasAeronaveMin: horas, notas: notas === '' ? null : notas },
  }
}

// --- «Faltan para el próximo servicio» (Mejoras 1) ---

/**
 * Minutos que faltan para el próximo servicio si la base de servicio es `baseMin`:
 * intervalo − (total − base). null si queda fuera de 0..intervalo (servicio vencido o base mayor
 * que las horas totales): no se puede mostrar como «faltan».
 */
export function faltanDesdeBase(
  totalMin: number,
  baseMin: number,
  intervaloMin: number,
): number | null {
  const faltan = intervaloMin - (totalMin - baseMin)
  return faltan >= 0 && faltan <= intervaloMin ? faltan : null
}

export type ResultadoBaseDesdeFaltan = { ok: true; baseMin: number } | { ok: false; error: string }

/**
 * Base de servicio a partir de lo que falta: total − (intervalo − faltan). Ejemplo: HK900 con
 * 1250:00 h, servicio cada 100 h y 70:00 por volar hasta el servicio → ya voló 30:00 desde el
 * último servicio y la base es 1220:00. `faltan` debe estar entre 0:00 y el intervalo, y la base
 * resultante no puede ser negativa (la aeronave no ha volado lo suficiente para que haya pasado
 * ese tiempo desde su servicio).
 */
export function baseDesdeFaltan(
  totalMin: number,
  intervaloMin: number,
  faltanMin: number,
): ResultadoBaseDesdeFaltan {
  if (faltanMin < 0 || faltanMin > intervaloMin) {
    return {
      ok: false,
      error: `Debe estar entre 0:00 y ${formatearDuracion(intervaloMin)} (el intervalo de servicio).`,
    }
  }
  const desdeServicio = intervaloMin - faltanMin
  const baseMin = totalMin - desdeServicio
  if (baseMin < 0) {
    return {
      ok: false,
      error: `No cuadra con las horas totales: la aeronave tiene ${formatearDuracion(totalMin)} y con ese valor ya habría volado ${formatearDuracion(desdeServicio)} desde el último servicio.`,
    }
  }
  return { ok: true, baseMin }
}

/** Nota del servicio que se registra al ajustar «Faltan» con servicios ya registrados. */
export function notaDeAjusteManual(faltanMin: number, intervaloMin: number): string {
  return `Ajuste manual: faltaban ${formatearDuracion(faltanMin)} para el próximo servicio (servicio cada ${intervaloMin / 60} h).`
}
