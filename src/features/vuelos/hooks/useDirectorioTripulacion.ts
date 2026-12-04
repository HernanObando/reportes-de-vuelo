import { useQuery } from '@tanstack/react-query'
import { listarDirectorioTripulacion } from '../services/vuelosService'
import { CLAVES } from './claves'

/** Tripulación para elegir piloto, copiloto y operador (vista tripulantes_directorio). */
export function useDirectorioTripulacion() {
  return useQuery({ queryKey: CLAVES.directorio, queryFn: listarDirectorioTripulacion })
}
