import { useMemo } from 'react'
import { useDirectorioTripulacion } from '@/features/vuelos'
import { CARGOS_CON_HORAS, type TripulanteDeHoras } from '../types'

/** Pilotos y copilotos activos, por nombre (los que llevan control de horas). */
export function useTripulantesDeHoras() {
  const directorio = useDirectorioTripulacion()
  const lista = useMemo<TripulanteDeHoras[] | undefined>(
    () =>
      directorio.data
        ?.filter((t) => t.activo && CARGOS_CON_HORAS.includes(t.cargo))
        .map((t) => ({ id: t.id, nombre: t.nombre })),
    [directorio.data],
  )
  return {
    lista,
    cargando: directorio.isPending,
    error: directorio.error,
    refetch: directorio.refetch,
  }
}
