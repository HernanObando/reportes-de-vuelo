import { useMemo } from 'react'
import { calcularControlHoras, type FilaControl } from '@/domain/controlHoras'
import type { PeriodoLimite } from '@/domain/limites'
import {
  calcularPanelHoras,
  tiempoPorAeronave,
  type PanelHoras,
  type TiempoPorAeronave,
} from '@/domain/panelHoras'
import { vuelosParaFatiga } from '@/domain/vuelosExternos'
import type { DatosDeHoras, TripulanteDeHoras } from '../types'

/**
 * Panel de un tripulante: la cuenta es la de src/domain (la pantalla no calcula nada). Con sus
 * vuelos externos (Fase 9.3b): cuentan en sus horas y límites de fatiga.
 */
export function usePanelDeHoras(
  datos: DatosDeHoras,
  tripulanteId: string,
  referencia: string,
): PanelHoras {
  return useMemo(
    () =>
      calcularPanelHoras(
        tripulanteId,
        vuelosParaFatiga(datos.vuelos, datos.externos),
        datos.importadas,
        referencia,
      ),
    [datos, tripulanteId, referencia],
  )
}

export function useTiempoPorAeronave(
  datos: DatosDeHoras,
  tripulanteId: string,
  periodo: PeriodoLimite,
  referencia: string,
): TiempoPorAeronave {
  return useMemo(
    () =>
      tiempoPorAeronave(
        tripulanteId,
        datos.vuelos,
        datos.importadas,
        periodo,
        referencia,
        datos.externos,
      ),
    [datos, tripulanteId, periodo, referencia],
  )
}

/** Una fila por piloto y copiloto, con la misma cuenta del panel (con los vuelos externos). */
export function useControlDeHoras(
  datos: DatosDeHoras,
  tripulantes: readonly TripulanteDeHoras[],
  referencia: string,
): FilaControl[] {
  return useMemo(
    () =>
      calcularControlHoras(
        tripulantes,
        vuelosParaFatiga(datos.vuelos, datos.externos),
        datos.importadas,
        referencia,
      ),
    [datos, tripulantes, referencia],
  )
}
