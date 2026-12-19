import { useQuery } from '@tanstack/react-query'
import { contarSolicitudesPendientes } from '../services/solicitudesPendientesService'

/**
 * Clave bajo la de las solicitudes del módulo aerocivil (['aerocivil', 'solicitudes']): al
 * aprobar, rechazar o crear una solicitud, aerocivil invalida ese prefijo y el contador se
 * actualiza.
 */
const CLAVE_PENDIENTES = ['aerocivil', 'solicitudes', 'pendientes'] as const

/** Solicitudes de certificado firmado pendientes (solo se consulta para el director). */
export function useSolicitudesPendientes(habilitada: boolean): number {
  const consulta = useQuery({
    queryKey: CLAVE_PENDIENTES,
    queryFn: contarSolicitudesPendientes,
    enabled: habilitada,
  })
  return habilitada ? (consulta.data ?? 0) : 0
}
