// Tipos del módulo programacion (Fase 6, ADR-0009).
import type { HorasImportadasDia, VueloParaHoras } from '@/domain/horas'
import type { DiaProgramacion, EstadoProgramacion } from '@/domain/programacion'

/** Máximo de filas que devuelve la API por consulta (límite por defecto de Supabase). */
export const TAMANO_PAGINA_API = 1000

/** Cargos que tienen programación (como `pils()` del prototipo). */
export const CARGOS_CON_PROGRAMACION: readonly string[] = ['piloto', 'copiloto']

/** Retraso del guardado por lote: se guarda este tiempo después del último toque. */
export const RETRASO_GUARDADO_MS = 800

/** Fila de programacion_dias. */
export interface FilaProgramacion {
  id: string
  tripulanteId: string
  /** "AAAA-MM-DD". */
  fecha: string
  estadoProgramado: EstadoProgramacion | null
  /** Ajuste manual de la cumplida (null = se calcula). */
  estadoCumplido: EstadoProgramacion | null
}

/** Todo lo que necesita la programación de un mes. La base filtra por rol (RLS). */
export interface DatosProgramacionMes {
  filas: FilaProgramacion[]
  /** Vuelos del mes (para los días con vuelo reportado). */
  vuelos: VueloParaHoras[]
  /** Horas importadas del mes (también marcan días con vuelo, como `fh()`). */
  importadas: HorasImportadasDia[]
}

export interface TripulanteDeProgramacion {
  id: string
  nombre: string
}

/** Pestaña: la programación planeada o la cumplida (ajustes del director). */
export type Hoja = 'programada' | 'cumplida'

/** Un día que cambia de valor en una hoja. */
export interface CambioDeDia {
  hoja: Hoja
  tripulanteId: string
  fecha: string
  estado: DiaProgramacion
}

/** Escrituras de un lote, ya separadas como las acepta la base. */
export interface LoteDeProgramacion {
  /** Solo la columna estado_programado (insertar o cambiar). */
  programada: { tripulanteId: string; fecha: string; estado: DiaProgramacion }[]
  /** Solo la columna estado_cumplido (insertar o cambiar). */
  cumplida: { tripulanteId: string; fecha: string; estado: DiaProgramacion }[]
  /** Filas que quedan sin ningún estado: se borran (la base exige al menos uno). */
  borrar: { tripulanteId: string; fecha: string }[]
}

/** Estado del guardado por lote, para mostrarlo en pantalla. */
export type EstadoGuardado = 'al_dia' | 'pendiente' | 'guardando' | 'error'
