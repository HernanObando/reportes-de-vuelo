import { useMemo } from 'react'
import { alertasDeHoras } from '@/domain/controlHoras'
import { useControlDeHoras } from './useCalculosDeHoras'
import { useDatosDeHoras } from './useDatosDeHoras'
import { useTripulantesDeHoras } from './useTripulantesDeHoras'
import type { TripulanteDeHoras } from '../types'

const SIN_TRIPULANTES: readonly TripulanteDeHoras[] = []
const SIN_DATOS = { vuelos: [], externos: [], importadas: [] }

/** Alertas de horas de pilotos y copilotos activos a una fecha, con la cuenta del control. */
export function useAlertasDeHoras(referencia: string) {
  const tripulantes = useTripulantesDeHoras()
  const datos = useDatosDeHoras(referencia)
  const filas = useControlDeHoras(
    datos.data ?? SIN_DATOS,
    tripulantes.lista ?? SIN_TRIPULANTES,
    referencia,
  )
  const alertas = useMemo(() => alertasDeHoras(filas), [filas])
  return {
    alertas,
    cargando: tripulantes.cargando || datos.isPending,
    error: tripulantes.error ?? datos.error,
    reintentar: () => {
      void tripulantes.refetch()
      void datos.refetch()
    },
  }
}
