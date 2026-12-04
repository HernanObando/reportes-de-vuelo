import { useMutation, useQueryClient } from '@tanstack/react-query'
import { actualizarAeronave, crearAeronave, eliminarAeronave } from '../services/aeronavesService'
import type { DatosAeronave } from '../types'
import { CLAVE_MANTENIMIENTO } from './claves'

/**
 * Mutación que, al terminar bien, invalida todas las consultas del módulo y espera a que
 * se recarguen (así la pantalla muestra los datos guardados).
 */
function useMutacionMantenimiento<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE_MANTENIMIENTO }),
  })
}

/** Crea (sin id) o actualiza (con id) una aeronave. */
export function useGuardarAeronave() {
  return useMutacionMantenimiento(async ({ id, datos }: { id?: string; datos: DatosAeronave }) => {
    if (id) await actualizarAeronave(id, datos)
    else await crearAeronave(datos)
  })
}

export function useEliminarAeronave() {
  return useMutacionMantenimiento((id: string) => eliminarAeronave(id))
}
