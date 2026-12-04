// Tipos del módulo vuelos (Fase 4.1): registro de vuelo. Referencia: views.vuelo, guardar,
// readCond, cbRead y TIPOS del prototipo (docs/legacy/reportes_vuelo.html). ADR-0006.
import type { DatosCombustible } from '@/domain/combustible'

/** Valores de vuelos.tipo_vuelo (CHECK de la tabla). */
export type TipoVuelo = 'ferry' | 'survey' | 'test_flight' | 'entrenamiento' | 'otro'

/** Tipos de vuelo en el orden del prototipo (`TIPOS`). */
export const TIPOS_VUELO: readonly { valor: TipoVuelo; etiqueta: string }[] = [
  { valor: 'ferry', etiqueta: 'Ferry' },
  { valor: 'survey', etiqueta: 'Survey' },
  { valor: 'test_flight', etiqueta: 'Test flight' },
  { valor: 'entrenamiento', etiqueta: 'Entrenamiento' },
  { valor: 'otro', etiqueta: 'Otro' },
]

/** Bucket privado de Storage con los documentos de los vuelos (ADR-0002). */
export const BUCKET_VUELOS = 'vuelos-adjuntos'

/** CHECK de vuelos.observaciones. */
export const MAX_OBSERVACIONES = 2000

/** Cargos de la tripulación (columna tripulantes.cargo). */
export type CargoTripulacion = 'piloto' | 'copiloto' | 'operador' | 'despachador'

/** Persona de la tripulación para elegir en el formulario (vista tripulantes_directorio). */
export interface TripulanteDelDirectorio {
  id: string
  nombre: string
  cargo: CargoTripulacion
  activo: boolean
}

/** Vuelo listo para guardar: todo validado y los tiempos ya calculados en minutos. */
export interface DatosVuelo {
  /** "AAAA-MM-DD". */
  fecha: string
  aeronaveId: string
  pilotoId: string
  copilotoId: string | null
  /** Nombre del operador (vuelos.operador es texto, como en el prototipo). */
  operador: string | null
  origen: string
  destino: string
  /** "HH:MM" de 24 h. */
  horaEncendido: string
  horaApagado: string
  horaDespegue: string
  horaAterrizaje: string
  tiempoTotalMin: number
  tiempoVueloMin: number
  tiempoVisualMin: number | null
  tiempoInstrumentosMin: number | null
  tipoVuelo: TipoVuelo
  /** Solo cuando el tipo es "otro". */
  tipoVueloOtro: string | null
  numeroHoja: string | null
  combustible: DatosCombustible | null
  observaciones: string | null
}

/** Resultado de subir los documentos de un vuelo ya guardado. */
export interface ResultadoAdjuntos {
  subidos: number
  fallidos: { nombre: string; motivo: string }[]
}

export interface VueloRegistrado {
  vueloId: string
  adjuntos: ResultadoAdjuntos
}

/** Lo que se necesita para revisar los avisos antes de guardar. */
export interface EntradaAvisos {
  fecha: string
  tiempoTotalMin: number
  /** Piloto y, si hay, copiloto. */
  tripulantes: readonly string[]
}
