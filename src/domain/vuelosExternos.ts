/**
 * Vuelos externos (Fase 9.3b, ADR-0021; decisiones de Darío, 14-dic-2026): vuelos que un piloto
 * hace por fuera de la compañía, en una aeronave que no es de la flota.
 *
 * - En la BITÁCORA van en su propio renglón, con las mismas reglas de día, noche e instrumentos
 *   (ver `vueloExternoEnLaBitacora` en bitacora.ts). OBSERVACIONES = «Vuelo externo – <compañía>».
 * - Cuentan en las HORAS y la FATIGA del tripulante (día, quincena, mes, trimestre y año) con su
 *   tiempo total, pero no hacen que su mes cuente como «mes con vuelos» para la regla de las horas
 *   importadas (ver `registrosDeHoras`).
 * - NO entran en lo que es de la compañía: reportes de la Aerocivil, Historial, horas de la flota,
 *   indicadores del mes (vuelos y tiempos), estadísticas ni cartas y certificados de horas. Esas
 *   pantallas leen solo la tabla `vuelos`; los externos van en `vuelos_externos`.
 *
 * Funciones puras: sin React ni E/S. Las horas en minutos enteros; las fechas "AAAA-MM-DD".
 */
import type { VueloParaHoras } from './horas'

/** Cargo del tripulante en el vuelo externo: dice en qué columnas de la bitácora van sus horas. */
export type CargoExterno = 'copiloto' | 'autonomo' | 'entrenamiento'

/** Nombre de cada cargo en pantalla. */
export const ETIQUETA_DE_CARGO_EXTERNO: Record<CargoExterno, string> = {
  copiloto: 'Copiloto',
  autonomo: 'Autónomo (piloto al mando)',
  entrenamiento: 'Entrenamiento',
}

/** Los tres cargos en el orden del formulario. */
export const CARGOS_EXTERNOS = Object.keys(ETIQUETA_DE_CARGO_EXTERNO) as CargoExterno[]

export function esCargoExterno(valor: unknown): valor is CargoExterno {
  return (CARGOS_EXTERNOS as readonly unknown[]).includes(valor)
}

/** OBSERVACIONES de la bitácora para un vuelo externo: «Vuelo externo – <compañía>». */
export function observacionesDeVueloExterno(compania: string): string {
  return `Vuelo externo – ${compania.trim()}`
}

/** Lo que necesitan Horas, Control de horas, alertas y fatiga de un vuelo externo. */
export interface VueloExternoParaHoras {
  tripulanteId: string
  fecha: string
  /** Tiempo total (encendido → apagado): la misma base de horas que los vuelos de la compañía. */
  tiempoTotalMin: number
  /** Matrícula escrita a mano (no es de la flota): para listarlo marcado como «externo». */
  matricula: string
}

/** Los vuelos externos como vuelos para las horas del tripulante, marcados como externos. */
export function externosParaHoras(externos: readonly VueloExternoParaHoras[]): VueloParaHoras[] {
  return externos.map((e) => ({
    fecha: e.fecha,
    pilotoId: e.tripulanteId,
    copilotoId: null,
    tiempoTotalMin: e.tiempoTotalMin,
    externo: true,
  }))
}

/**
 * Vuelos que cuentan para las horas y la fatiga de los tripulantes: los de la compañía y los
 * externos. Solo para horas, alertas y límites: lo que es de la compañía (flota, indicadores,
 * reportes) usa únicamente `vuelos`.
 */
export function vuelosParaFatiga(
  vuelos: readonly VueloParaHoras[],
  externos: readonly VueloExternoParaHoras[],
): VueloParaHoras[] {
  return [...vuelos, ...externosParaHoras(externos)]
}
