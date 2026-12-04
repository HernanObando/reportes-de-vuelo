import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { alertasDeTodos, type AlertaVencimiento } from '@/domain/vencimientos'
import { listarTripulantes, obtenerUsuarioVinculado } from '../services/tripulacionService'
import type { Tripulante } from '../types'
import { CLAVES } from './claves'

/** Todos los tripulantes que el usuario puede ver (el piloto, solo el suyo: RLS). */
export function useTripulantes() {
  return useQuery({ queryKey: CLAVES.tripulantes, queryFn: listarTripulantes })
}

/**
 * Un tripulante de la lista (misma consulta y misma caché que useTripulantes).
 * data es null si no existe o el usuario no lo puede ver.
 */
export function useTripulante(id: string | null | undefined) {
  return useQuery({
    queryKey: CLAVES.tripulantes,
    queryFn: listarTripulantes,
    enabled: Boolean(id),
    select: (lista: Tripulante[]) => lista.find((t) => t.id === id) ?? null,
  })
}

/** Usuario de la aplicación vinculado al tripulante (solo lectura). */
export function useUsuarioVinculado(tripulanteId: string) {
  return useQuery({
    queryKey: CLAVES.usuarioVinculado(tripulanteId),
    queryFn: () => obtenerUsuarioVinculado(tripulanteId),
  })
}

/**
 * Alertas de vencimiento (ámbar y rojo, rojos primero) de los tripulantes activos, con la
 * regla de src/domain/vencimientos.ts.
 */
export function useAlertasDeVencimiento(
  tripulantes: readonly Tripulante[],
  hoy: string,
): AlertaVencimiento[] {
  return useMemo(
    () =>
      alertasDeTodos(
        tripulantes.filter((t) => t.activo),
        hoy,
      ),
    [tripulantes, hoy],
  )
}
