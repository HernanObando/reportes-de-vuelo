/**
 * Historial de vuelos (Fase 4.2, ADR-0006): filtros y totales de la lista. Funciones puras:
 * reciben los vuelos ya leídos. El prototipo (`views.hist`) no tenía filtros ni totales.
 */

export interface VueloFiltrable {
  /** "AAAA-MM-DD". */
  fecha: string
  aeronaveId: string
  pilotoId: string
  copilotoId: string | null
  tipoVuelo: string
  tiempoTotalMin: number
  tiempoVueloMin: number
}

/** Cada criterio vacío ('' o null) no filtra. */
export interface FiltroVuelos {
  /** "AAAA-MM". */
  mes: string
  aeronaveId: string
  /** Tripulante que fue piloto o copiloto del vuelo. */
  tripulanteId: string
  tipoVuelo: string
}

export const FILTRO_VUELOS_VACIO: FiltroVuelos = {
  mes: '',
  aeronaveId: '',
  tripulanteId: '',
  tipoVuelo: '',
}

/** Vuelos que cumplen todos los criterios, por fecha descendente (a igual fecha, se conserva el orden). */
export function filtrarVuelos<T extends VueloFiltrable>(
  vuelos: readonly T[],
  filtro: FiltroVuelos,
): T[] {
  return vuelos
    .filter(
      (v) =>
        (filtro.mes === '' || v.fecha.startsWith(`${filtro.mes}-`)) &&
        (filtro.aeronaveId === '' || v.aeronaveId === filtro.aeronaveId) &&
        (filtro.tripulanteId === '' ||
          v.pilotoId === filtro.tripulanteId ||
          v.copilotoId === filtro.tripulanteId) &&
        (filtro.tipoVuelo === '' || v.tipoVuelo === filtro.tipoVuelo),
    )
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0))
}

export interface TotalesDeVuelos {
  vuelos: number
  tiempoTotalMin: number
  tiempoVueloMin: number
}

/** Número de vuelos y suma de tiempo total y de vuelo. */
export function totalesDeVuelos(vuelos: readonly VueloFiltrable[]): TotalesDeVuelos {
  return vuelos.reduce<TotalesDeVuelos>(
    (t, v) => ({
      vuelos: t.vuelos + 1,
      tiempoTotalMin: t.tiempoTotalMin + v.tiempoTotalMin,
      tiempoVueloMin: t.tiempoVueloMin + v.tiempoVueloMin,
    }),
    { vuelos: 0, tiempoTotalMin: 0, tiempoVueloMin: 0 },
  )
}

/** Meses ("AAAA-MM") que tienen vuelos, del más reciente al más antiguo. */
export function mesesConVuelos(vuelos: readonly Pick<VueloFiltrable, 'fecha'>[]): string[] {
  return [...new Set(vuelos.map((v) => v.fecha.slice(0, 7)))].sort().reverse()
}
