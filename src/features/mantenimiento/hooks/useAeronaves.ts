import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { situacionDeMantenimiento, type SituacionMantenimiento } from '@/domain/mantenimiento'
import { listarAeronaves } from '../services/aeronavesService'
import type { Aeronave } from '../types'
import { CLAVES } from './claves'

/** Toda la flota (todos los roles la leen: RLS). */
export function useAeronaves() {
  return useQuery({ queryKey: CLAVES.aeronaves, queryFn: listarAeronaves })
}

/**
 * Situación de mantenimiento de cada aeronave (horas totales, desde el último servicio,
 * restantes y estado), con la regla de src/domain/mantenimiento.ts.
 */
export function useSituacionesDeMantenimiento(
  aeronaves: readonly Aeronave[],
): Map<string, SituacionMantenimiento> {
  return useMemo(
    () => new Map(aeronaves.map((a) => [a.id, situacionDeMantenimiento(a, a.minutosVuelo)])),
    [aeronaves],
  )
}
