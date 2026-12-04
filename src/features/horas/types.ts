// Tipos del módulo horas (Fase 5.1): panel de horas del piloto y control de horas de Dirección.
import type { HorasImportadasDia } from '@/domain/horas'
import type { VueloParaPanel } from '@/domain/panelHoras'

/** Máximo de filas que devuelve la API por consulta (límite por defecto de Supabase). */
export const TAMANO_PAGINA_API = 1000

/** Cargos que llevan control de horas. */
export const CARGOS_CON_HORAS: readonly string[] = ['piloto', 'copiloto']

/** Vuelos y horas importadas de una ventana de fechas, ya en la forma que pide src/domain. */
export interface DatosDeHoras {
  vuelos: VueloParaPanel[]
  importadas: HorasImportadasDia[]
}

/** Tripulante que se puede elegir en el panel o que sale en el control. */
export interface TripulanteDeHoras {
  id: string
  nombre: string
}
