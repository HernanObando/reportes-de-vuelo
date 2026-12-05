// Tipos del módulo aerocivil (Fases 7.1 y 7.2, ADR-0010 y ADR-0011): reportes mensuales en Excel
// y en PDF.
import type { HorasImportadasDia } from '@/domain/horas'
import type {
  AeronaveParaReporte,
  DiaDeProgramacion,
  EncabezadoPlantilla,
  LibroAerocivil,
  LibroPdf,
  TripulanteParaReporte,
  VueloParaReporte,
} from '@/domain/reportesAerocivil'

export type { LibroAerocivil, LibroPdf }

/** Máximo de filas que devuelve la API por consulta (límite por defecto de Supabase). */
export const TAMANO_PAGINA_API = 1000

/** Cargos que salen en HORAS y en PROGRAMACIÓN (como `pils()` del prototipo). */
export const CARGOS_DE_PILOTO: readonly string[] = ['piloto', 'copiloto']

/** Lo que se lee de la base para armar los reportes de un año. La base filtra por rol (RLS). */
export interface DatosDeReportes {
  anio: number
  /** Código, revisión y fecha de revisión de cada plantilla (Configuración, P1). */
  encabezados: {
    control: EncabezadoPlantilla
    horas: EncabezadoPlantilla
    programacion: EncabezadoPlantilla
  }
  aeronaves: AeronaveParaReporte[]
  /** Todos los tripulantes, por nombre (nombres de piloto y copiloto en CONTROL). */
  tripulantes: TripulanteParaReporte[]
  /** Solo pilotos y copilotos, por nombre (filas de HORAS y de PROGRAMACIÓN). */
  pilotos: TripulanteParaReporte[]
  /** Vuelos desde el 1 de noviembre del año anterior (trimestre de enero) hasta fin de año. */
  vuelos: VueloParaReporte[]
  /** Horas importadas de Excel en la misma ventana. */
  importadas: HorasImportadasDia[]
  /** Programación (programada y ajustes de la cumplida) del año. */
  programacion: DiaDeProgramacion[]
}

/** Libro listo para descargar. */
export interface ArchivoGenerado {
  nombre: string
  datos: Uint8Array
  /** Avisos para el usuario (p. ej. aeronaves sin hoja en la plantilla). */
  avisos: string[]
}
