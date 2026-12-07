/**
 * Tiempos de un vuelo: horas "HH:MM" de 24 h, duraciones en minutos enteros y
 * validaciones del registro de vuelo. Reglas del prototipo (docs/legacy/reportes_vuelo.html)
 * y ADR-0003. Funciones puras: sin React, sin E/S.
 */

export const MINUTOS_POR_DIA = 1440

/** Mismo patrón que `m()` del prototipo (línea 105): 00:00 a 23:59, dos dígitos en la hora. */
const PATRON_HORA_24H = /^([01]\d|2[0-3]):[0-5]\d$/

function exigirMinutosEnteros(minutos: number, nombre: string): void {
  if (!Number.isInteger(minutos) || minutos < 0) {
    throw new RangeError(`${nombre} debe ser un número entero de minutos mayor o igual a 0.`)
  }
}

/** "HH:MM" (24 h) → minutos desde medianoche, o null si no es válida. Prototipo: `m()`. */
export function parsearHora(texto: string | null | undefined): number | null {
  if (!PATRON_HORA_24H.test(texto ?? '')) return null
  const [horas, minutos] = (texto as string).split(':').map(Number)
  return horas * 60 + minutos
}

/** "HH:MM:SS" (o con fracción de segundo), como devuelve las horas la base de datos. */
const PATRON_HORA_DE_LA_BASE = /^(([01]\d|2[0-3]):[0-5]\d):[0-5]\d(\.\d+)?$/

/**
 * Hora como la devuelve la base ("08:00:00") → "HH:MM" para los formularios (H-01). Una hora que
 * ya viene como "HH:MM" o cualquier otro texto queda igual (si no es válida, el formulario lo
 * dice); null o vacío → "".
 */
export function horaDeLaBase(texto: string | null | undefined): string {
  const limpio = (texto ?? '').trim()
  const m = PATRON_HORA_DE_LA_BASE.exec(limpio)
  return m ? m[1] : limpio
}

/**
 * Minutos de `inicio` a `fin`. Si la resta es negativa, el vuelo cruzó la medianoche y se
 * suman 1440 (23:30 → 01:00 = 90). null si alguna hora no es válida. Prototipo: `diff()`.
 */
export function diferenciaMinutos(inicio: string, fin: string): number | null {
  const a = parsearHora(inicio)
  const b = parsearHora(fin)
  if (a === null || b === null) return null
  const d = b - a
  return d < 0 ? d + MINUTOS_POR_DIA : d
}

/** Minutos → "H:MM" sin límite de 24 h (75030 → "1250:30"). Prototipo: `hm()`. */
export function formatearDuracion(minutos: number): string {
  exigirMinutosEnteros(minutos, 'La duración')
  return `${Math.floor(minutos / 60)}:${String(minutos % 60).padStart(2, '0')}`
}

/** Minutos → "HH:MM" con dos dígitos en la hora (90 → "01:30"). Prototipo: `hmS()`. */
export function formatearHora(minutos: number): string {
  exigirMinutosEnteros(minutos, 'La hora')
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`
}

// --- Duraciones escritas a mano (H-04) -------------------------------------------------------

/** Mensaje cuando los minutos pasan de 59. */
export const ERROR_MINUTOS_DE_DURACION = 'Los minutos van de 00 a 59 (H:MM).'

/**
 * Lee una duración escrita a mano. El teclado numérico del iPhone no tiene ":", así que:
 * - Solo dígitos: los **dos últimos son los minutos** y el resto las horas ("0200" y "200" →
 *   2:00, "130" → 1:30, "125030" → 1250:30). Con **1 o 2 dígitos son solo minutos** ("45" →
 *   0:45, "5" → 0:05).
 * - Con ":": horas y 1 o 2 dígitos de minutos ("2:00", "1250:5" → 1250:05).
 * - Con "." o "," (teclado decimal): exactamente 2 dígitos de minutos ("2.00", "2,30"). "2.5" se
 *   rechaza para que no se confunda con dos horas y media.
 * Vacío = 0.
 */
function leerDuracion(texto: string | null | undefined): number | 'formato' | 'minutos' {
  const limpio = (texto ?? '').trim()
  if (limpio === '') return 0
  // Con separador, o solo dígitos (grupo de horas vacío cuando hay 1 o 2).
  const partes =
    /^(\d+):(\d{1,2})$/.exec(limpio) ??
    /^(\d+)[.,](\d{2})$/.exec(limpio) ??
    /^(\d*?)(\d{1,2})$/.exec(limpio)
  if (!partes) return 'formato'
  const horas = Number(partes[1])
  const minutos = Number(partes[2])
  return minutos > 59 ? 'minutos' : horas * 60 + minutos
}

/** Minutos de una duración escrita (ver `leerDuracion`); null si no es válida. */
export function minutosDeDuracion(texto: string | null | undefined): number | null {
  const leida = leerDuracion(texto)
  return typeof leida === 'number' ? leida : null
}

/** Error de una duración escrita para mostrar en el campo, o null si es válida. */
export function errorDeDuracion(texto: string, errorDeFormato: string): string | null {
  const leida = leerDuracion(texto)
  if (typeof leida === 'number') return null
  return leida === 'minutos' ? ERROR_MINUTOS_DE_DURACION : errorDeFormato
}

/** Lo escrito → "H:MM". Si está vacío o no es válido queda igual, para que se vea y se corrija. */
export function formatearDuracionEscrita(texto: string): string {
  const minutos = minutosDeDuracion(texto)
  return texto.trim() === '' || minutos === null ? texto : formatearDuracion(minutos)
}

/** Fecha de calendario "YYYY-MM-DD" de un instante en Colombia. Prototipo: `hoyB()`. */
export function fechaEnBogota(instante: Date): string {
  return instante.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
}

export interface EntradaTiemposVuelo {
  encendido: string
  apagado: string
  despegue: string
  aterrizaje: string
  /** Opcional: vacío o ausente cuenta como 0, igual que en el prototipo. */
  visual?: string | null
  /** Opcional: vacío o ausente cuenta como 0, igual que en el prototipo. */
  instrumentos?: string | null
}

export type ErrorTiemposVuelo =
  /** Alguna de las 4 horas no es "HH:MM" de 24 h (guardar / guardaEdit). */
  | 'hora_invalida'
  /** Tiempo de vuelo mayor que el total (guardar / guardaEdit). */
  | 'vuelo_supera_total'
  /** Visual o instrumentos escritos pero no son una duración válida (readCond). */
  | 'condicion_invalida'
  /** Visual + instrumentos mayor que el total (readCond). */
  | 'condiciones_superan_total'

export type ResultadoTiemposVuelo =
  | {
      ok: true
      tiempoTotalMin: number
      tiempoVueloMin: number
      tiempoVisualMin: number
      tiempoInstrumentosMin: number
    }
  | { ok: false; error: ErrorTiemposVuelo; tiempoTotalMin?: number; sumaCondicionesMin?: number }

/**
 * Calcula y valida los tiempos de un vuelo en el mismo orden que el prototipo
 * (`guardar` / `guardaEdit` y luego `readCond`) y devuelve el primer error.
 * - Tiempo total = encendido → apagado. Tiempo de vuelo = despegue → aterrizaje.
 */
export function calcularTiemposVuelo(entrada: EntradaTiemposVuelo): ResultadoTiemposVuelo {
  const total = diferenciaMinutos(entrada.encendido, entrada.apagado)
  const vuelo = diferenciaMinutos(entrada.despegue, entrada.aterrizaje)
  if (total === null || vuelo === null) return { ok: false, error: 'hora_invalida' }
  if (vuelo > total) return { ok: false, error: 'vuelo_supera_total', tiempoTotalMin: total }

  const visual = minutosDeDuracion(entrada.visual)
  const instrumentos = minutosDeDuracion(entrada.instrumentos)
  if (visual === null || instrumentos === null) return { ok: false, error: 'condicion_invalida' }
  if (visual + instrumentos > total) {
    return {
      ok: false,
      error: 'condiciones_superan_total',
      tiempoTotalMin: total,
      sumaCondicionesMin: visual + instrumentos,
    }
  }
  return {
    ok: true,
    tiempoTotalMin: total,
    tiempoVueloMin: vuelo,
    tiempoVisualMin: visual,
    tiempoInstrumentosMin: instrumentos,
  }
}

/** Fecha y hora de un instante en Colombia y en UTC, en 24 h (encabezado de la app). */
export interface RelojDeVuelo {
  /** Fecha de Colombia, corta: "sáb 5 dic 2026". */
  fechaCorta: string
  /** La misma fecha completa, para lectores de pantalla: "sábado 5 de diciembre de 2026". */
  fechaLarga: string
  /** "HH:MM" en Colombia (America/Bogota, UTC−5 todo el año). */
  horaLocal: string
  /** "HH:MM" en UTC (hora Zulu). */
  horaUtc: string
  /** "6 dic" si en UTC ya es otro día que en Colombia; null si es el mismo. */
  diaUtcDistinto: string | null
}

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES_DEL_ANIO = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

function partesDelInstante(instante: Date, zona: 'America/Bogota' | 'UTC') {
  const formato = new Intl.DateTimeFormat('en-GB', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const partes = Object.fromEntries(formato.formatToParts(instante).map((p) => [p.type, p.value]))
  const anio = Number(partes.year)
  const mes = Number(partes.month)
  const dia = Number(partes.day)
  return {
    anio,
    dia,
    mes: MESES_DEL_ANIO[mes - 1],
    diaDeSemana: DIAS_SEMANA[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()],
    hora: `${partes.hour}:${partes.minute}`,
  }
}

/** Fecha y hora de Colombia y hora UTC de un instante, siempre en formato de 24 horas. */
export function relojDeVuelo(instante: Date): RelojDeVuelo {
  const local = partesDelInstante(instante, 'America/Bogota')
  const utc = partesDelInstante(instante, 'UTC')
  return {
    fechaCorta: `${local.diaDeSemana.slice(0, 3)} ${local.dia} ${local.mes.slice(0, 3)} ${local.anio}`,
    fechaLarga: `${local.diaDeSemana} ${local.dia} de ${local.mes} de ${local.anio}`,
    horaLocal: local.hora,
    horaUtc: utc.hora,
    diaUtcDistinto: utc.dia === local.dia ? null : `${utc.dia} ${utc.mes.slice(0, 3)}`,
  }
}
