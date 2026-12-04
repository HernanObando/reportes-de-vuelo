import { useQuery } from '@tanstack/react-query'
import { listarServicios } from '../services/serviciosService'
import { CLAVES } from './claves'

/** Servicios de una aeronave con sus documentos (todos los roles leen el historial). */
export function useServicios(aeronaveId: string) {
  return useQuery({
    queryKey: CLAVES.servicios(aeronaveId),
    queryFn: () => listarServicios(aeronaveId),
  })
}
