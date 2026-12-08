/**
 * Control de horas de Dirección (Fase 5.1, ADR-0007): una fila por tripulante con sus horas
 * en los 5 periodos y su nivel de fatiga, y el orden de la tabla. Cada fila sale de
 * `resumenDeHoras`, la misma cuenta del panel de horas, así que las cifras coinciden.
 */
import type { AcumuladosHoras, HorasImportadasDia, VueloParaHoras } from './horas'
import type { EstadoLimite, EvaluacionLimite, NivelFatiga, PeriodoLimite } from './limites'
import { resumenDeHoras } from './panelHoras'

export interface TripulanteParaControl {
  id: string
  nombre: string
}

export interface FilaControl {
  tripulanteId: string
  nombre: string
  acumulados: AcumuladosHoras
  evaluaciones: EvaluacionLimite[]
  nivel: NivelFatiga
}

export type ColumnaControl = 'nombre' | PeriodoLimite | 'estado'
export type DireccionOrden = 'asc' | 'desc'

const comparar = (a: string, b: string): number => a.localeCompare(b, 'es')

export function calcularControlHoras(
  tripulantes: readonly TripulanteParaControl[],
  vuelos: readonly VueloParaHoras[],
  importadas: readonly HorasImportadasDia[],
  referencia: string,
): FilaControl[] {
  return tripulantes
    .map((t) => {
      const { acumulados, evaluaciones, nivel } = resumenDeHoras(
        t.id,
        vuelos,
        importadas,
        referencia,
      )
      return { tripulanteId: t.id, nombre: t.nombre, acumulados, evaluaciones, nivel }
    })
    .sort((a, b) => comparar(a.nombre, b.nombre))
}

const RANGO_ESTADO: Record<EstadoLimite, number> = { verde: 0, ambar: 1, rojo: 2 }

/** Orden por columna: nombre (A–Z), minutos de un periodo o estado (más grave y más usado). */
function diferencia(a: FilaControl, b: FilaControl, columna: ColumnaControl): number {
  if (columna === 'nombre') return comparar(a.nombre, b.nombre)
  if (columna === 'estado') {
    return (
      RANGO_ESTADO[a.nivel.estado] - RANGO_ESTADO[b.nivel.estado] ||
      a.nivel.porcentaje - b.nivel.porcentaje
    )
  }
  return a.acumulados[columna] - b.acumulados[columna]
}

/** Copia ordenada; a igualdad de la columna se desempata por nombre. */
export function ordenarControl(
  filas: readonly FilaControl[],
  columna: ColumnaControl,
  direccion: DireccionOrden,
): FilaControl[] {
  const signo = direccion === 'asc' ? 1 : -1
  return [...filas].sort(
    (a, b) => signo * diferencia(a, b, columna) || comparar(a.nombre, b.nombre),
  )
}

export interface AlertaDeHoras {
  tripulanteId: string
  nombre: string
  estado: Exclude<EstadoLimite, 'verde'>
  /** Los límites en ámbar o rojo, en el orden de los periodos. */
  limites: EvaluacionLimite[]
}

/**
 * Tripulantes del control de horas que tienen algún límite en ámbar o rojo: primero los rojos y,
 * dentro de cada estado, el más cerca (o más pasado) de su límite. Prototipo: el aviso de
 * `horasPanel` (allí desde el 80 %; aquí con el criterio único del 50 %, ADR-0003).
 */
export function alertasDeHoras(filas: readonly FilaControl[]): AlertaDeHoras[] {
  return filas
    .filter((f) => f.nivel.estado !== 'verde')
    .sort(
      (a, b) =>
        RANGO_ESTADO[b.nivel.estado] - RANGO_ESTADO[a.nivel.estado] ||
        b.nivel.porcentaje - a.nivel.porcentaje ||
        comparar(a.nombre, b.nombre),
    )
    .map((f) => ({
      tripulanteId: f.tripulanteId,
      nombre: f.nombre,
      estado: f.nivel.estado as AlertaDeHoras['estado'],
      limites: f.evaluaciones.filter((e) => e.estado !== 'verde'),
    }))
}
