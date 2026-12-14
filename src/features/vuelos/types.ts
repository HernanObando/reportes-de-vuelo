// Tipos del módulo vuelos (Fase 4.1): registro de vuelo. Referencia: views.vuelo, guardar,
// readCond, cbRead y TIPOS del prototipo (docs/legacy/reportes_vuelo.html). ADR-0006.
import type { VueloOriginal } from '@/domain/avisosVuelo'
import type { ClaseDeAeronave } from '@/domain/bitacora'
import type { DatosCombustible } from '@/domain/combustible'
import type { ReferenciaHoraria } from '@/domain/referenciaHoraria'
import type { CargoExterno } from '@/domain/vuelosExternos'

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
  /** "HH:MM" de 24 h, tal como se reportaron, en `referenciaHoraria`. */
  horaEncendido: string
  horaApagado: string
  horaDespegue: string
  horaAterrizaje: string
  /** COL (hora local Colombia) o UTC (ADR-0020). */
  referenciaHoraria: ReferenciaHoraria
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
  /** Al editar: el vuelo guardado, para no contar sus horas dos veces. */
  original?: VueloOriginal
}

/** Vuelo ya guardado (lista, detalle y edición). */
export interface VueloGuardado extends DatosVuelo {
  id: string
  /** Archivo de Excel de origen; null si se registró en la app. */
  fuenteImportacion: string | null
}

/** Documento adjunto de un vuelo (tabla adjuntos). */
export interface AdjuntoDeVuelo {
  id: string
  ruta: string
  nombreArchivo: string
  tipoMime: string | null
  tamanoBytes: number | null
}

/** Resultado de eliminar un vuelo: cuántos documentos no se pudieron borrar de Storage. */
export interface ResultadoEliminacionVuelo {
  archivosSinBorrar: number
}

/** Máximo de filas que devuelve la API por consulta (límite por defecto de Supabase). */
export const MAXIMO_FILAS_API = 1000

// --- Sesiones de simulador (Fase 9.3a, ADR-0019) ---
// Solo van en la bitácora (columna SIMULADOR): no cuentan en horas, control de horas, alertas,
// fatiga, indicadores ni certificados de horas.

/** Bucket privado de Storage con los certificados de las sesiones de simulador. */
export const BUCKET_SIMULADOR = 'simulador-certificados'

/** CHECK de sesiones_simulador.equipo (migración 20261212180000, aplicada el 12-dic-2026). */
export const MAX_EQUIPO_SIMULADO = 100

/** Sesión lista para guardar. */
export interface DatosSesionSimulador {
  tripulanteId: string
  /** "AAAA-MM-DD". */
  fecha: string
  tiempoMin: number
  /**
   * Descripción opcional (va en ETAPAS de la bitácora, ej. «Simulador IFR estático»); `null` si no
   * se escribió nada (migración 20261212190000, aplicada el 12-dic-2026).
   */
  equipo: string | null
}

/** Certificado de una sesión (fila de adjuntos). */
export interface CertificadoDeSesion {
  id: string
  ruta: string
  nombreArchivo: string
}

export interface SesionSimulador extends DatosSesionSimulador {
  id: string
  certificados: CertificadoDeSesion[]
}

// --- Vuelos externos (Fase 9.3b, ADR-0021) ---
// Van en la bitácora del piloto (renglón propio) y cuentan en sus horas, alertas y fatiga; NO
// entran en reportes de la Aerocivil, Historial, horas de la flota, indicadores, estadísticas ni
// cartas y certificados de horas de la compañía.

/** Bucket privado de Storage con los soportes (opcionales) de los vuelos externos. */
export const BUCKET_VUELOS_EXTERNOS = 'vuelos-externos-soportes'

/** CHECK de vuelos_externos (migración 20261214120000). */
export const MAX_MARCA_EXTERNA = 60
export const MAX_TIPO_EXTERNO = 30
export const MAX_MATRICULA_EXTERNA = 20
export const MAX_MOTOR_EXTERNO = 60
export const MAX_COMPANIA_EXTERNA = 100

/** Vuelo externo listo para guardar. Horas "HH:MM" tal como se reportaron. */
export interface DatosVueloExterno {
  tripulanteId: string
  /** "AAAA-MM-DD". */
  fecha: string
  marca: string
  clase: ClaseDeAeronave
  tipo: string
  matricula: string
  /** Motor (MARCA MOTOR de la bitácora), opcional. */
  motor: string | null
  /** H.P., opcional. */
  hp: number | null
  origen: string
  destino: string
  /** Compañía u operador: va en OBSERVACIONES («Vuelo externo – <compañía>»). */
  compania: string
  cargo: CargoExterno
  referenciaHoraria: ReferenciaHoraria
  horaEncendido: string
  horaApagado: string
  /** Encendido → apagado (con cruce de medianoche). */
  tiempoTotalMin: number
  tiempoInstrumentosMin: number | null
}

/** Soporte de un vuelo externo (fila de adjuntos). */
export interface SoporteDeVueloExterno {
  id: string
  ruta: string
  nombreArchivo: string
}

export interface VueloExterno extends DatosVueloExterno {
  id: string
  soportes: SoporteDeVueloExterno[]
}
