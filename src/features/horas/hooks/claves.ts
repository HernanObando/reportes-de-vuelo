import { CLAVE_VUELOS } from '@/features/vuelos'

/**
 * Las horas salen de los vuelos: la clave empieza por la del módulo de vuelos para que
 * registrar, editar o eliminar un vuelo refresque también el panel y el control de horas.
 */
export const CLAVES = {
  datos: (desde: string, hasta: string) => [...CLAVE_VUELOS, 'horas', desde, hasta] as const,
  bitacora: (tripulanteId: string, hasta: string) =>
    [...CLAVE_VUELOS, 'bitacora', tripulanteId, hasta] as const,
}
