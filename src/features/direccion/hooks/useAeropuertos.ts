import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  actualizarAeropuerto,
  cambiarActivoAeropuerto,
  crearAeropuerto,
  eliminarAeropuerto,
  listarAeropuertos,
} from '../services/aeropuertosService'
import type { Aeropuerto, DatosAeropuerto } from '../types'
import { CLAVE_DIRECCION, CLAVES } from './claves'

/** Todos los aeropuertos (todos los roles los leen: RLS). */
export function useAeropuertos() {
  return useQuery({ queryKey: CLAVES.aeropuertos, queryFn: listarAeropuertos })
}

/**
 * Mutación que, al terminar bien, invalida todas las consultas del módulo y espera a que
 * se recarguen (así la pantalla muestra los datos guardados).
 */
function useMutacionDireccion<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE_DIRECCION }),
  })
}

/** Crea (sin aeropuerto) o actualiza (con aeropuerto) un aeropuerto. */
export function useGuardarAeropuerto() {
  return useMutacionDireccion(
    ({ aeropuerto, datos }: { aeropuerto?: Aeropuerto; datos: DatosAeropuerto }) =>
      aeropuerto ? actualizarAeropuerto(aeropuerto, datos) : crearAeropuerto(datos),
  )
}

export function useCambiarActivoAeropuerto() {
  return useMutacionDireccion(({ id, activo }: { id: string; activo: boolean }) =>
    cambiarActivoAeropuerto(id, activo),
  )
}

export function useEliminarAeropuerto() {
  return useMutacionDireccion((aeropuerto: Aeropuerto) => eliminarAeropuerto(aeropuerto))
}
