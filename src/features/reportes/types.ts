// Tipos del módulo reportes (Fase 8.1, ADR-0013): estadísticas, bases de datos, respaldos y limpieza.
import type { DatosCombustible } from '@/domain/combustible'
import type { VueloParaEstadistica } from '@/domain/cartas'
import type { HorasImportadasDia } from '@/domain/horas'
import type { ObjetoDeStorage } from '@/domain/respaldos'

/** Filas por página al leer de la base (el máximo de la API de Supabase es 1000). */
export const TAMANO_PAGINA_API = 1000

/** Un vuelo con lo que necesitan las estadísticas: tiempos, tipo y combustible. */
export interface VueloDeEstadistica extends VueloParaEstadistica {
  combustible: DatosCombustible | null
}

export interface AeronaveDeEstadistica {
  id: string
  matricula: string
  modelo: string | null
}

export interface TripulanteDeEstadistica {
  id: string
  nombre: string
}

/** Todo lo que lee la pantalla de estadísticas para un mes. */
export interface DatosDeEstadisticas {
  /** Vuelos de los 12 meses que terminan en el mes elegido. */
  vuelos: VueloDeEstadistica[]
  aeronaves: AeronaveDeEstadistica[]
  tripulantes: TripulanteDeEstadistica[]
  /** Horas importadas de Excel del mes elegido. */
  importadas: HorasImportadasDia[]
}

/** Un respaldo guardado (fila de la tabla respaldos). */
export interface Respaldo {
  id: string
  fecha: string
  nota: string | null
  ruta: string
  tamanoBytes: number | null
}

/** Resultado de crear un respaldo: se descarga siempre; guardarlo en el servidor puede fallar. */
export interface ResultadoDeRespaldo {
  nombre: string
  datos: Uint8Array
  totalFilas: number
  /** Si no se pudo guardar en el servidor (la descarga sí sale). */
  errorAlGuardar: string | null
  respaldo: Respaldo | null
}

/** Archivo huérfano listo para mostrar. */
export type ArchivoHuerfano = ObjetoDeStorage

export interface ResultadoDeLimpieza {
  borrados: number
  sinBorrar: number
}
