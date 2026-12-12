/**
 * Exportación del historial de vuelos a Excel (Fase 9.2b, paridad F3): las mismas columnas
 * de vuelos de «Bases de datos», con los tiempos como duración ([h]:mm) y la referencia de las
 * horas (COL o UTC, ADR-0020) junto a ellas. Reglas puras.
 */
import type { DatosCombustible, TipoCombustible } from './combustible'
import { duracion, type TablaDeDatos } from './exportacion'
import type { ReferenciaHoraria } from './referenciaHoraria'

export interface VueloDelHistorial {
  fecha: string
  numeroHoja: string | null
  aeronaveId: string
  pilotoId: string
  copilotoId: string | null
  origen: string
  destino: string
  horaEncendido: string
  horaApagado: string
  horaDespegue: string
  horaAterrizaje: string
  /** Referencia de las cuatro horas: COL o UTC (ADR-0020). */
  referenciaHoraria: ReferenciaHoraria
  tiempoTotalMin: number
  tiempoVueloMin: number
  tiempoVisualMin: number | null
  tiempoInstrumentosMin: number | null
  operador: string | null
  combustible: DatosCombustible | null
  observaciones: string | null
}

/** Cómo se escribe lo que el vuelo guarda por id o por código. */
export interface TextosDelHistorial<T> {
  matricula: (aeronaveId: string) => string
  nombre: (tripulanteId: string) => string
  tipo: (vuelo: T) => string
}

const COMBUSTIBLE: Record<TipoCombustible, string> = { jet_a1: 'Jet A1', avgas: 'AVGAS' }

const COLUMNAS = [
  'Fecha',
  'Hoja N°',
  'Matrícula',
  'Piloto',
  'Copiloto',
  'Origen',
  'Destino',
  'Encendido',
  'Apagado',
  'Despegue',
  'Aterrizaje',
  'Referencia',
  'Tiempo total',
  'Tiempo de vuelo',
  'Visual',
  'Instrumentos',
  'Tipo de vuelo',
  'Operador',
  'Combustible',
  'Tanqueado',
  'Unidad tanqueado',
  'Total en aeronave',
  'Unidad total',
  'Remanente',
  'Unidad remanente',
  'Observaciones',
]

/** Una hoja «Historial» con los vuelos en el orden recibido. */
export function tablaDelHistorial<T extends VueloDelHistorial>(
  vuelos: readonly T[],
  textos: TextosDelHistorial<T>,
): TablaDeDatos {
  return {
    nombre: 'Historial',
    columnas: COLUMNAS,
    filas: vuelos.map((v) => [
      v.fecha,
      v.numeroHoja,
      textos.matricula(v.aeronaveId),
      textos.nombre(v.pilotoId),
      v.copilotoId === null ? null : textos.nombre(v.copilotoId),
      v.origen,
      v.destino,
      v.horaEncendido || null,
      v.horaApagado || null,
      v.horaDespegue || null,
      v.horaAterrizaje || null,
      v.referenciaHoraria,
      duracion(v.tiempoTotalMin),
      duracion(v.tiempoVueloMin),
      duracion(v.tiempoVisualMin),
      duracion(v.tiempoInstrumentosMin),
      textos.tipo(v),
      v.operador,
      v.combustible?.tipo ? COMBUSTIBLE[v.combustible.tipo] : null,
      v.combustible?.tanqueado?.valor ?? null,
      v.combustible?.tanqueado?.unidad ?? null,
      v.combustible?.total?.valor ?? null,
      v.combustible?.total?.unidad ?? null,
      v.combustible?.remanente?.valor ?? null,
      v.combustible?.remanente?.unidad ?? null,
      v.observaciones,
    ]),
  }
}

/** Cómo empieza el nombre del archivo: el historial de Dirección o los vuelos del piloto. */
export type ArchivoDeExportacion = 'historial-de-vuelos' | 'mis-vuelos'

/** "<archivo>-<mes elegido>.xlsx", o con "todos-<fecha>" sin filtro de mes. */
export function nombreDeArchivoDelHistorial(
  archivo: ArchivoDeExportacion,
  mes: string,
  hoy: string,
): string {
  return `${archivo}-${mes === '' ? `todos-${hoy}` : mes}.xlsx`
}
