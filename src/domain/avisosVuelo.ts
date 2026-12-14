/**
 * Avisos del registro de vuelo (Fase 4.1, ADR-0006). No bloquean: la pantalla los muestra y
 * pide confirmación antes de guardar. Funciones puras: reciben los datos ya leídos.
 *
 * - Programación: el piloto o el copiloto tiene LIBRE o VACACIONES programado ese día. En el
 *   prototipo (`syncProg`) el aviso salía después de guardar ("estaba en LIBRE"); ahora sale antes.
 * - Límites de horas: con este vuelo, algún tripulante llega o supera un límite (día,
 *   quincena, mes, trimestre o año). El prototipo no avisaba al registrar: los límites solo se
 *   veían en el panel de horas. Se usan las reglas de src/domain/horas.ts y limites.ts.
 */
import {
  acumularHoras,
  registrosDeHoras,
  type HorasImportadasDia,
  type VueloParaHoras,
} from './horas'
import { evaluarLimites, type EvaluacionLimite } from './limites'

/** Estados de la programación que avisan al registrar un vuelo. */
export const ESTADOS_QUE_AVISAN = ['libre', 'vacaciones'] as const
export type EstadoQueAvisa = (typeof ESTADOS_QUE_AVISAN)[number]

function avisa(estado: string): estado is EstadoQueAvisa {
  return (ESTADOS_QUE_AVISAN as readonly string[]).includes(estado)
}

/** Estado programado de un tripulante en el día del vuelo. */
export interface DiaProgramado {
  tripulanteId: string
  estado: string
}

export interface AvisoProgramacion {
  tripulanteId: string
  estado: EstadoQueAvisa
}

/**
 * Avisos de programación: de los tripulantes del vuelo (en ese orden), los que tienen LIBRE o
 * VACACIONES ese día. Los otros estados (VUELO, RESERVA, SIMULADOR…) no avisan, y una persona
 * que no es del vuelo se ignora.
 */
export function avisosDeProgramacion(
  dias: readonly DiaProgramado[],
  tripulantesDelVuelo: readonly string[],
): AvisoProgramacion[] {
  const avisos: AvisoProgramacion[] = []
  for (const tripulanteId of tripulantesDelVuelo) {
    const dia = dias.find((d) => d.tripulanteId === tripulanteId && avisa(d.estado))
    if (dia) avisos.push({ tripulanteId, estado: dia.estado as EstadoQueAvisa })
  }
  return avisos
}

/**
 * Tiempo total ya registrado de un tripulante en un día: suma de sus vuelos de la compañía, de sus
 * vuelos externos (Fase 9.3b, ADR-0021) o horas importadas.
 */
export interface HorasPrevias {
  tripulanteId: string
  fecha: string
  minutos: number
  origen: 'vuelo' | 'externo' | 'importada'
}

export interface LimiteAlcanzado {
  tripulanteId: string
  evaluacion: EvaluacionLimite
}

export interface EntradaLimitesConVuelo {
  /** Fecha del vuelo nuevo ("AAAA-MM-DD"). Todo su tiempo cuenta ese día. */
  fecha: string
  /** Tiempo total (encendido → apagado) del vuelo nuevo: base de horas (ADR-0002, decisión 1). */
  tiempoTotalMin: number
  /** Piloto y copiloto del vuelo nuevo. */
  tripulantes: readonly string[]
  horasPrevias: readonly HorasPrevias[]
}

/**
 * Límites que cada tripulante alcanza o supera (estado rojo: 100 % o más) al sumar el vuelo
 * nuevo a sus horas previas. Las horas importadas de un mes solo cuentan si ese mes no tiene
 * vuelos de la compañía, regla de `registrosDeHoras`; el vuelo nuevo cuenta como vuelo de su mes y
 * los vuelos externos suman sin contar para esa regla.
 */
function limitesConVuelo(
  entrada: EntradaLimitesConVuelo,
  estado: EvaluacionLimite['estado'],
): LimiteAlcanzado[] {
  const resultado: LimiteAlcanzado[] = []
  for (const tripulanteId of entrada.tripulantes) {
    const propias = entrada.horasPrevias.filter((h) => h.tripulanteId === tripulanteId)
    const vuelos: VueloParaHoras[] = propias
      .filter((h) => h.origen !== 'importada')
      .map((h) => ({
        fecha: h.fecha,
        pilotoId: tripulanteId,
        copilotoId: null,
        tiempoTotalMin: h.minutos,
        externo: h.origen === 'externo',
      }))
    vuelos.push({
      fecha: entrada.fecha,
      pilotoId: tripulanteId,
      copilotoId: null,
      tiempoTotalMin: entrada.tiempoTotalMin,
    })
    const importadas: HorasImportadasDia[] = propias
      .filter((h) => h.origen === 'importada')
      .map((h) => ({ tripulanteId, fecha: h.fecha, minutos: h.minutos }))
    const acumulados = acumularHoras(
      registrosDeHoras(tripulanteId, vuelos, importadas),
      entrada.fecha,
    )
    for (const evaluacion of evaluarLimites(acumulados)) {
      if (evaluacion.estado === estado) resultado.push({ tripulanteId, evaluacion })
    }
  }
  return resultado
}

/** Límites que cada tripulante alcanza o supera con el vuelo (estado rojo): piden confirmación. */
export function limitesAlcanzadosConVuelo(entrada: EntradaLimitesConVuelo): LimiteAlcanzado[] {
  return limitesConVuelo(entrada, 'rojo')
}

/**
 * Límites que con el vuelo llegan al 50 % o más pero no al 100 % (estado ámbar): nota
 * informativa dentro del formulario, sin diálogo (decisión de Darío, Fase 4.1).
 */
export function limitesCercanosConVuelo(entrada: EntradaLimitesConVuelo): LimiteAlcanzado[] {
  return limitesConVuelo(entrada, 'ambar')
}

/** Vuelo que ya está guardado y se está editando: sus horas no deben contarse dos veces. */
export interface VueloOriginal {
  fecha: string
  tiempoTotalMin: number
  /** Piloto y copiloto del vuelo guardado. */
  tripulantes: readonly string[]
}

/**
 * Horas previas sin el vuelo que se está editando: resta su tiempo total del día y del
 * tripulante que corresponda (el vuelo nuevo se suma aparte). Las horas importadas no se
 * tocan, y nunca queda menos de 0.
 */
export function horasPreviasSinVuelo(
  horasPrevias: readonly HorasPrevias[],
  original: VueloOriginal,
): HorasPrevias[] {
  return horasPrevias.map((h) =>
    h.origen === 'vuelo' &&
    h.fecha === original.fecha &&
    original.tripulantes.includes(h.tripulanteId)
      ? { ...h, minutos: Math.max(0, h.minutos - original.tiempoTotalMin) }
      : h,
  )
}
