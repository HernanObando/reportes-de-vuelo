/**
 * Piezas puras del editor de programación (sin React): arman la tabla del mes a partir de
 * la base y de los cambios aún sin guardar, y separan esos cambios en el lote que se guarda.
 * Las reglas (cumplida, descanso, consecutivas) siguen en src/domain/programacion.ts.
 */
import { diasDelMes, registrosDeHoras } from '@/domain/horas'
import { diasConVueloReportado, type DiaProgramacion } from '@/domain/programacion'
import type {
  CambioDeDia,
  DatosProgramacionMes,
  FilaProgramacion,
  Hoja,
  LoteDeProgramacion,
  TripulanteDeProgramacion,
} from '../types'

export interface MesDeTripulante {
  tripulante: TripulanteDeProgramacion
  /** Programada, con los cambios sin guardar. Índice 0 = día 1. */
  programada: DiaProgramacion[]
  /** Ajustes de la cumplida, con los cambios sin guardar (null = sin ajuste). */
  ajustes: DiaProgramacion[]
  /** Días (1 a n) con vuelo reportado o horas importadas, como `fDias`. */
  diasConVuelo: number[]
}

export const claveDeDia = (hoja: Hoja, tripulanteId: string, fecha: string): string =>
  `${hoja}|${tripulanteId}|${fecha}`

export const fechaDelDia = (anioMes: string, dia: number): string =>
  `${anioMes}-${String(dia).padStart(2, '0')}`

const claveDeFila = (tripulanteId: string, fecha: string) => `${tripulanteId}|${fecha}`

function indexarFilas(filas: readonly FilaProgramacion[]): Map<string, FilaProgramacion> {
  return new Map(filas.map((f) => [claveDeFila(f.tripulanteId, f.fecha), f]))
}

/** Valor guardado en la base de una hoja (programada: estado programado; cumplida: ajuste). */
export const valorGuardado = (fila: FilaProgramacion | undefined, hoja: Hoja): DiaProgramacion =>
  (hoja === 'programada' ? fila?.estadoProgramado : fila?.estadoCumplido) ?? null

/** Una fila por tripulante (en el orden recibido) con sus días del mes. */
export function armarMes(
  anioMes: string,
  tripulantes: readonly TripulanteDeProgramacion[],
  datos: DatosProgramacionMes,
  pendientes: ReadonlyMap<string, CambioDeDia>,
): MesDeTripulante[] {
  const n = diasDelMes(anioMes)
  const filas = indexarFilas(datos.filas)
  const valor = (hoja: Hoja, tripulanteId: string, fecha: string): DiaProgramacion => {
    const pendiente = pendientes.get(claveDeDia(hoja, tripulanteId, fecha))
    if (pendiente) return pendiente.estado
    return valorGuardado(filas.get(claveDeFila(tripulanteId, fecha)), hoja)
  }
  return tripulantes.map((tripulante) => {
    const fechas = Array.from({ length: n }, (_, i) => fechaDelDia(anioMes, i + 1))
    return {
      tripulante,
      programada: fechas.map((f) => valor('programada', tripulante.id, f)),
      ajustes: fechas.map((f) => valor('cumplida', tripulante.id, f)),
      diasConVuelo: diasConVueloReportado(
        registrosDeHoras(tripulante.id, datos.vuelos, datos.importadas),
        anioMes,
      ),
    }
  })
}

/**
 * Separa los cambios sin guardar en escrituras para la base:
 * - poner un estado → upsert de esa columna;
 * - vaciar una columna cuando la otra tiene estado → upsert con null;
 * - vaciar cuando la otra también queda vacía → borrar la fila (o nada, si no existe).
 */
export function armarLote(
  filasGuardadas: readonly FilaProgramacion[],
  pendientes: ReadonlyMap<string, CambioDeDia>,
): LoteDeProgramacion {
  const filas = indexarFilas(filasGuardadas)
  const lote: LoteDeProgramacion = { programada: [], cumplida: [], borrar: [] }
  const borradas = new Set<string>()
  for (const cambio of pendientes.values()) {
    const { hoja, tripulanteId, fecha, estado } = cambio
    const fila = filas.get(claveDeFila(tripulanteId, fecha))
    const otraHoja: Hoja = hoja === 'programada' ? 'cumplida' : 'programada'
    const otroPendiente = pendientes.get(claveDeDia(otraHoja, tripulanteId, fecha))
    const otro = otroPendiente ? otroPendiente.estado : valorGuardado(fila, otraHoja)
    if (estado === null && otro === null) {
      const k = claveDeFila(tripulanteId, fecha)
      if (fila && !borradas.has(k)) {
        borradas.add(k)
        lote.borrar.push({ tripulanteId, fecha })
      }
      continue
    }
    // Vaciar una columna de una fila que no existe: la crea el upsert de la otra columna.
    if (estado === null && !fila) continue
    lote[hoja].push({ tripulanteId, fecha, estado })
  }
  return lote
}
