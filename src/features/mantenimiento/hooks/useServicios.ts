import { useQuery } from '@tanstack/react-query'
import { listarServicios, tieneServicios } from '../services/serviciosService'
import { CLAVES } from './claves'

/** Servicios de una aeronave con sus documentos (todos los roles leen el historial). */
export function useServicios(aeronaveId: string) {
  return useQuery({
    queryKey: CLAVES.servicios(aeronaveId),
    queryFn: () => listarServicios(aeronaveId),
  })
}

/** ¿La aeronave tiene servicios? Solo consulta al editar una aeronave existente. */
export function useTieneServicios(aeronaveId: string | undefined) {
  return useQuery({
    queryKey: [...CLAVES.servicios(aeronaveId ?? ''), 'existe'],
    queryFn: () => tieneServicios(aeronaveId ?? ''),
    enabled: aeronaveId !== undefined,
  })
}
