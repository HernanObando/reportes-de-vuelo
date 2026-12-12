/**
 * Referencia horaria de cada vuelo (ADR-0020): los vuelos nacionales se reportan en hora local de
 * Colombia (COL) y los internacionales o fuera del país en UTC. Las horas se guardan tal como se
 * reportan, junto con su referencia; donde se necesita la hora del día (la noche de la bitácora, el
 * orden de los vuelos de un día) se convierten a hora Colombia con estas funciones. La fecha del
 * vuelo es la reportada y no se cambia.
 */
import { formatearHora, MINUTOS_POR_DIA, parsearHora } from './tiempos'

/** Valores de vuelos.referencia_horaria (CHECK de la tabla). */
export type ReferenciaHoraria = 'COL' | 'UTC'

export const REFERENCIAS_HORARIAS: readonly ReferenciaHoraria[] = ['COL', 'UTC']

/** Por defecto (y la de los vuelos anteriores a la columna y los importados). */
export const REFERENCIA_POR_DEFECTO: ReferenciaHoraria = 'COL'

/** Colombia = UTC − 5 h todo el año (no tiene horario de verano). */
export const DIFERENCIA_DE_COLOMBIA_CON_UTC_MIN = -5 * 60

/** Para el selector del formulario. */
export const NOMBRE_DE_REFERENCIA: Record<ReferenciaHoraria, string> = {
  COL: 'Hora local Colombia (COL)',
  UTC: 'UTC (Z)',
}

/** Prefijo OACI de los aeropuertos de Colombia. */
const PREFIJO_OACI_COLOMBIA = 'SK'
const CODIGO_OACI = /^[A-Z]{4}$/

export function esReferenciaHoraria(valor: unknown): valor is ReferenciaHoraria {
  return REFERENCIAS_HORARIAS.includes(valor as ReferenciaHoraria)
}

/** Lo que trae la base → referencia; un valor desconocido o vacío cuenta como COL. */
export function referenciaDe(valor: string | null | undefined): ReferenciaHoraria {
  return esReferenciaHoraria(valor) ? valor : REFERENCIA_POR_DEFECTO
}

/**
 * Hora "HH:MM" reportada en `referencia` → la misma hora en Colombia ("HH:MM"). UTC − 5 h, dando la
 * vuelta al día (02:00 UTC → 21:00 COL). null si la hora falta o no es "HH:MM".
 */
export function horaEnColombia(
  hora: string | null | undefined,
  referencia: ReferenciaHoraria,
): string | null {
  const minutos = parsearHora(hora)
  if (minutos === null) return null
  if (referencia === 'COL') return formatearHora(minutos)
  const enColombia =
    (minutos + DIFERENCIA_DE_COLOMBIA_CON_UTC_MIN + MINUTOS_POR_DIA) % MINUTOS_POR_DIA
  return formatearHora(enColombia)
}

/**
 * Para ordenar vuelos de una misma fecha reportada: minutos desde las 00:00 de esa fecha, en hora
 * Colombia y SIN dar la vuelta al día (02:00 UTC → −180, es decir 21:00 COL del día anterior; 08:00
 * COL → 480). Así un vuelo de madrugada UTC queda antes que uno de la mañana. null si falta la hora.
 */
export function minutosEnColombiaDesdeLaFecha(
  hora: string | null | undefined,
  referencia: ReferenciaHoraria,
): number | null {
  const minutos = parsearHora(hora)
  if (minutos === null) return null
  return referencia === 'UTC' ? minutos + DIFERENCIA_DE_COLOMBIA_CON_UTC_MIN : minutos
}

/**
 * Referencia que se sugiere al registrar: UTC si el origen o el destino es un código OACI completo
 * que no empieza por «SK» (fuera de Colombia); si no, COL. El usuario puede cambiarla.
 */
export function referenciaSugerida(origen: string, destino: string): ReferenciaHoraria {
  const fueraDeColombia = [origen, destino]
    .map((c) => c.trim().toUpperCase())
    .some((c) => CODIGO_OACI.test(c) && !c.startsWith(PREFIJO_OACI_COLOMBIA))
  return fueraDeColombia ? 'UTC' : 'COL'
}
