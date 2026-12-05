import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useDirectorioTripulacion } from '@/features/vuelos'
import { consultarProgramacionDelMes } from '../services/programacionService'
import { CARGOS_CON_PROGRAMACION, type TripulanteDeProgramacion } from '../types'
import { CLAVES } from './claves'

/** Programación, vuelos y horas importadas del mes. La base filtra por rol (RLS). */
export function useProgramacionDelMes(anioMes: string) {
  return useQuery({
    queryKey: CLAVES.mes(anioMes),
    queryFn: () => consultarProgramacionDelMes(anioMes),
  })
}

/** Pilotos y copilotos activos, en orden alfabético por nombre (decisión de la Fase 2). */
export function useTripulantesDeProgramacion() {
  const directorio = useDirectorioTripulacion()
  const lista = useMemo<TripulanteDeProgramacion[] | undefined>(
    () =>
      directorio.data
        ?.filter((t) => t.activo && CARGOS_CON_PROGRAMACION.includes(t.cargo))
        .map((t) => ({ id: t.id, nombre: t.nombre }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [directorio.data],
  )
  return {
    lista,
    cargando: directorio.isPending,
    error: directorio.error,
    refetch: directorio.refetch,
  }
}
