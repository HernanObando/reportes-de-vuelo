/**
 * Programación de tripulaciones: estados, regla de descanso, máximo de asignaciones
 * consecutivas, programación cumplida y propuesta automática. Reglas del prototipo
 * (restCheck, maxRun, candProg, autoProg, getS, getC, cumRaw, syncProg de
 * docs/legacy/reportes_vuelo.html) y ADR-0004. La regla de descanso ya NO es la del prototipo: la
 * reemplazó una decisión de Darío (ADR-0004 y ADR-0009). Funciones puras: sin React, sin E/S.
 */
import type { RegistroHoras } from './horas'

/** Estados guardados en programacion_dias (mismos valores que la base de datos). */
export const ESTADOS_PROGRAMACION = [
  'vuelo',
  'reserva',
  'libre',
  'simulador',
  'escuela_tierra',
  'blanco',
  'vacaciones',
  'operaciones',
] as const

export type EstadoProgramacion = (typeof ESTADOS_PROGRAMACION)[number]

/** Estado de un día; null = día sin asignar (vacío en el prototipo). */
export type DiaProgramacion = EstadoProgramacion | null

/**
 * Estados que cuentan como asignación para el máximo consecutivo. Prototipo `ASG`
 * (l. 344): VUELO, VUELO/ESCUELA (ahora VUELO, decisión P12), ESCUELA DE TIERRA,
 * SIMULADOR y RESERVA. OPERACIONES, LIBRE, BLANCO, VACACIONES y vacío no cuentan.
 */
export const ESTADOS_ASIGNACION: readonly EstadoProgramacion[] = [
  'vuelo',
  'escuela_tierra',
  'simulador',
  'reserva',
]

/** Máximo de asignaciones consecutivas. Prototipo `MAXC` (l. 344). */
export const MAX_ASIGNACIONES_CONSECUTIVAS = 5
/** Mínimo de días de descanso contados en el mes. */
export const MIN_DIAS_DESCANSO = 9
/** Un periodo de descanso suma al mínimo si tiene al menos estos días seguidos. */
export const MIN_DIAS_DE_PERIODO = 2
/** Debe existir al menos un periodo de descanso de estos días seguidos. */
export const MIN_DIAS_DE_PERIODO_LARGO = 3
/** Estados que son descanso: libres de toda actividad de la compañía. */
export const ESTADOS_DE_DESCANSO: readonly EstadoProgramacion[] = ['libre', 'vacaciones']

const DESDE_PROTOTIPO: Record<string, EstadoProgramacion> = {
  VUELO: 'vuelo',
  'VUELO/ESCUELA': 'vuelo', // decisión P12
  RESERVA: 'reserva',
  LIBRE: 'libre',
  SIMULADOR: 'simulador',
  'ESCUELA DE TIERRA': 'escuela_tierra',
  BLANCO: 'blanco',
  VACACIONES: 'vacaciones',
  OPERACIONES: 'operaciones',
}

/**
 * Estado del prototipo → estado nuevo, como `getS` (l. 334): vacío → null,
 * VUELO/ESCUELA → vuelo, desconocido → blanco. Para la migración de datos.
 */
export function estadoDesdePrototipo(valor: string | null | undefined): DiaProgramacion {
  if (valor === undefined || valor === null || valor === '') return null
  return DESDE_PROTOTIPO[valor] ?? 'blanco'
}

export interface RevisionDescanso {
  /** Todos los días de descanso del mes (LIBRE y VACACIONES), incluidos los sueltos. */
  diasDeDescanso: number
  /** Días que suman al mínimo: los de periodos de 2 o más días seguidos. */
  diasContados: number
  /** Longitud de cada periodo de descanso, en orden (un día suelto es un periodo de 1). */
  bloques: number[]
  /** Hay al menos un periodo de 3 o más días seguidos. */
  tienePeriodoLargo: boolean
  cumple: boolean
}

/**
 * Regla de descanso (decisión de Darío; reemplaza a `restCheck` del prototipo): CUMPLE si los días de
 * descanso de periodos de 2 o más días seguidos suman 9 o más y hay al menos un periodo de 3 o más.
 * LIBRE y VACACIONES son descanso y, seguidos, forman el mismo periodo. Los periodos largos cuentan
 * completos (más descanso nunca es incumplimiento); los días sueltos no suman pero no penalizan.
 * Se mira solo el mes: un periodo no continúa del mes anterior ni al siguiente.
 */
export function revisarDescanso(dias: readonly DiaProgramacion[]): RevisionDescanso {
  const bloques: number[] = []
  let actual = 0
  for (const d of dias) {
    if (d !== null && ESTADOS_DE_DESCANSO.includes(d)) {
      actual++
    } else {
      if (actual) bloques.push(actual)
      actual = 0
    }
  }
  if (actual) bloques.push(actual)

  const diasDeDescanso = bloques.reduce((s, x) => s + x, 0)
  const diasContados = bloques.reduce((s, x) => s + (x >= MIN_DIAS_DE_PERIODO ? x : 0), 0)
  const tienePeriodoLargo = bloques.some((x) => x >= MIN_DIAS_DE_PERIODO_LARGO)
  return {
    diasDeDescanso,
    diasContados,
    bloques,
    tienePeriodoLargo,
    cumple: diasContados >= MIN_DIAS_DESCANSO && tienePeriodoLargo,
  }
}

/** Mayor racha de asignaciones consecutivas. Prototipo `maxRun` (l. 345). */
export function maximoAsignacionesConsecutivas(dias: readonly DiaProgramacion[]): number {
  let maximo = 0
  let racha = 0
  for (const d of dias) {
    if (d !== null && ESTADOS_ASIGNACION.includes(d)) {
      racha++
      if (racha > maximo) maximo = racha
    } else {
      racha = 0
    }
  }
  return maximo
}

export interface RevisionProgramacion {
  descanso: RevisionDescanso
  maximoConsecutivas: number
  /** Cumple el descanso y no supera 5 asignaciones consecutivas. */
  cumple: boolean
}

export function revisarProgramacion(dias: readonly DiaProgramacion[]): RevisionProgramacion {
  const descanso = revisarDescanso(dias)
  const maximoConsecutivas = maximoAsignacionesConsecutivas(dias)
  return {
    descanso,
    maximoConsecutivas,
    cumple: descanso.cumple && maximoConsecutivas <= MAX_ASIGNACIONES_CONSECUTIVAS,
  }
}

/** Patrones de descanso que prueba el prototipo, en su orden. */
const PATRONES_DESCANSO: readonly (readonly number[])[] = [
  [3, 2, 2, 2],
  [2, 3, 2, 2],
  [2, 2, 3, 2],
  [2, 2, 2, 3],
]

/**
 * Candidatos de programación para un mes de `n` días, como `candProg` (l. 346–350):
 * 5 bloques de trabajo (VUELO, cada uno ≤ 5 días) alternados con 4 bloques de descanso
 * (LIBRE) según los patrones 3-2-2-2 en distinto orden. El primer bloque de trabajo va de
 * 1 a 5 días y el resto de días de trabajo se reparte entre los otros 4 bloques, girando
 * cuál recibe un día más. El orden de los candidatos es el del prototipo.
 */
export function candidatosDeProgramacion(n: number): EstadoProgramacion[][] {
  const candidatos: EstadoProgramacion[][] = []
  const diasTrabajo = n - MIN_DIAS_DESCANSO
  for (const patron of PATRONES_DESCANSO) {
    for (let primero = 1; primero <= MAX_ASIGNACIONES_CONSECUTIVAS; primero++) {
      const resto = diasTrabajo - primero
      if (resto < 0 || resto > 4 * MAX_ASIGNACIONES_CONSECUTIVAS) continue
      const base = Math.floor(resto / 4)
      const sobrante = resto % 4
      for (let giro = 0; giro < 4; giro++) {
        // El prototipo además descarta repartos con un bloque > 5, pero nunca ocurre: con
        // resto ≤ 20 cada bloque es ≤ 5 (resto = 20 da 5-5-5-5 sin sobrante). Se omite.
        const trabajo = [primero]
        for (let q = 0; q < 4; q++) trabajo.push(base + ((q + giro) % 4 < sobrante ? 1 : 0))
        const dias: EstadoProgramacion[] = []
        for (let q = 0; q < 5; q++) {
          for (let d = 0; d < trabajo[q]; d++) dias.push('vuelo')
          if (q < 4) for (let d = 0; d < patron[q]; d++) dias.push('libre')
        }
        candidatos.push(dias)
      }
    }
  }
  return candidatos
}

export interface PilotoParaPropuesta {
  id: string
  /** Programación actual del mes (se conservan sus días de VACACIONES). */
  programadaActual: readonly DiaProgramacion[]
}

export interface PropuestaPiloto {
  id: string
  dias: DiaProgramacion[]
  /** false solo si ningún candidato sirve (mes sin candidatos): las vacaciones son descanso. */
  cumple: boolean
}

export interface ResultadoPropuesta {
  propuestas: PropuestaPiloto[]
  /** Pilotos sin ningún candidato que cumpla (no ocurre en meses de 28 a 31 días). */
  pilotosSinCumplir: string[]
}

/**
 * Propuesta automática del mes, como `autoProg` (l. 351–359). Determinista: el resultado
 * depende solo de las entradas, incluido el ORDEN de `pilotos` (el índice de cada piloto
 * reparte los candidatos y los días de RESERVA).
 * 1. Para cada candidato se copian los días de VACACIONES del piloto y se revisan las reglas.
 * 2. Se elige el candidato válido número (i × 13 + 3) mod (cantidad de válidos). Las vacaciones son
 *    descanso (solo alargan periodos y cortan rachas), así que si hay candidatos son todos válidos;
 *    solo un mes sin candidatos deja al piloto en BLANCO y sin cumplir.
 * 3. Los días VUELO con (día0 + i) mod 7 = 3 pasan a RESERVA (día0 empieza en 0).
 */
export function proponerProgramacion(
  pilotos: readonly PilotoParaPropuesta[],
  n: number,
): ResultadoPropuesta {
  const candidatos = candidatosDeProgramacion(n)
  const propuestas: PropuestaPiloto[] = []
  const pilotosSinCumplir: string[] = []

  pilotos.forEach((piloto, i) => {
    const validos = candidatos
      .map((c) => {
        const dias: DiaProgramacion[] = c.slice()
        piloto.programadaActual.forEach((estado, d) => {
          if (estado === 'vacaciones' && d < dias.length) dias[d] = 'vacaciones'
        })
        return dias
      })
      .filter((dias) => revisarProgramacion(dias).cumple)
    const cumple = validos.length > 0
    if (!cumple) pilotosSinCumplir.push(piloto.id)
    const dias = cumple
      ? validos[(i * 13 + 3) % validos.length]
      : Array<DiaProgramacion>(n).fill('blanco')
    for (let d = 0; d < n; d++) if (dias[d] === 'vuelo' && (d + i) % 7 === 3) dias[d] = 'reserva'
    propuestas.push({ id: piloto.id, dias, cumple })
  })
  return { propuestas, pilotosSinCumplir }
}

/** Días del mes (1 a n) con vuelo reportado, como `fDias` (l. 339), a partir de los registros de horas. */
export function diasConVueloReportado(
  registros: readonly RegistroHoras[],
  anioMes: string,
): number[] {
  const dias = new Set<number>()
  for (const r of registros) {
    if (r.fecha.startsWith(`${anioMes}-`)) dias.add(Number(r.fecha.slice(8, 10)))
  }
  return [...dias].sort((a, b) => a - b)
}

export interface CumplidaDelMes {
  dias: DiaProgramacion[]
  /** Días (1 a n) con ajuste manual del director (borde resaltado en el prototipo). */
  diasAjustados: number[]
  /** Días (1 a n) con vuelo reportado que quedaron con otro estado (el "!" del prototipo). */
  diasConVueloCambiados: number[]
  /** Días en que la cumplida difiere de la programada (el "cambio(s)" del prototipo). */
  cambios: number
  diasVueloCumplida: number
  diasVueloProgramada: number
}

/**
 * Programación cumplida, como `getC` (l. 340): el ajuste manual tiene prioridad; si no
 * hay, un día con vuelo reportado es VUELO; si no, queda lo programado.
 */
export function calcularCumplida(
  programada: readonly DiaProgramacion[],
  diasConVuelo: readonly number[],
  ajustes: readonly DiaProgramacion[],
): CumplidaDelMes {
  const conVuelo = new Set(diasConVuelo)
  const dias = programada.map((p, i) => ajustes[i] ?? (conVuelo.has(i + 1) ? 'vuelo' : p))
  const diasAjustados: number[] = []
  const diasConVueloCambiados: number[] = []
  dias.forEach((estado, i) => {
    if (ajustes[i]) diasAjustados.push(i + 1)
    if (conVuelo.has(i + 1) && estado !== 'vuelo') diasConVueloCambiados.push(i + 1)
  })
  return {
    dias,
    diasAjustados,
    diasConVueloCambiados,
    cambios: dias.filter((d, i) => d !== programada[i]).length,
    diasVueloCumplida: dias.filter((d) => d === 'vuelo').length,
    diasVueloProgramada: programada.filter((d) => d === 'vuelo').length,
  }
}

export interface EfectoDeVuelo {
  /** Estado que queda en la programación programada ese día. */
  estado: EstadoProgramacion
  cambio: boolean
  /** Estado anterior que merece aviso al registrar el vuelo (LIBRE o VACACIONES). */
  aviso: 'libre' | 'vacaciones' | null
}

/**
 * Efecto de registrar un vuelo sobre la programación programada de un tripulante, como
 * `syncProg` (l. 575–578). La base de datos lo aplica con el trigger
 * sincronizar_programacion; esta función sirve para mostrar el aviso.
 */
export function efectoDeVueloEnProgramada(estadoPrevio: DiaProgramacion): EfectoDeVuelo {
  if (estadoPrevio === 'vuelo') return { estado: 'vuelo', cambio: false, aviso: null }
  const aviso = estadoPrevio === 'libre' || estadoPrevio === 'vacaciones' ? estadoPrevio : null
  return { estado: 'vuelo', cambio: true, aviso }
}

/**
 * Pintar un día (Fase 6): tocar con el pincel pone ese estado; tocar de nuevo con el mismo
 * estado lo deja vacío. En la programada así lo pidió Darío (el `paint` del prototipo nunca
 * vaciaba); en la cumplida es `paintC` (l. 341): vacío = sin ajuste, vuelve a lo calculado.
 */
export function alternarEstado(
  actual: DiaProgramacion,
  pincel: EstadoProgramacion,
): DiaProgramacion {
  return actual === pincel ? null : pincel
}

const LETRAS_SEMANA = 'DLMXJVS'

/**
 * Letra del día de la semana (D, L, M, X, J, V, S), como `wdl` (l. 333). `anioMes` es
 * "AAAA-MM" y `dia` va de 1 a fin de mes. Se calcula en UTC: no depende de la zona horaria.
 */
export function letraDelDia(anioMes: string, dia: number): string {
  const anio = Number(anioMes.slice(0, 4))
  const mes = Number(anioMes.slice(5, 7))
  return LETRAS_SEMANA[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()]
}

/**
 * Días (1 a n) con VUELO en la programada y sin vuelo reportado, solo los anteriores a hoy
 * (decisión de Darío, Fase 6: hoy el vuelo puede no estar registrado aún). Pendiente de
 * ADR-0006: el trigger marca VUELO y nunca lo desmarca, así que el director los corrige.
 */
export function diasVueloSinVueloReal(
  programada: readonly DiaProgramacion[],
  diasConVuelo: readonly number[],
  anioMes: string,
  hoy: string,
): number[] {
  const conVuelo = new Set(diasConVuelo)
  const dias: number[] = []
  programada.forEach((estado, i) => {
    const fecha = `${anioMes}-${String(i + 1).padStart(2, '0')}`
    if (estado === 'vuelo' && !conVuelo.has(i + 1) && fecha < hoy) dias.push(i + 1)
  })
  return dias
}
