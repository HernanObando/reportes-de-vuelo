import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { guardarCompania, obtenerCompania } from '../services/companiaService'
import type { DatosCompania } from '../types'
import { CLAVE_CONFIGURACION, CLAVES } from './claves'

/** Datos de la compañía (null si aún no se han guardado). Todos los roles los leen (RLS). */
export function useCompania() {
  return useQuery({ queryKey: CLAVES.compania, queryFn: obtenerCompania })
}

/**
 * Guarda los datos de la compañía: actualiza la fila (con id) o la crea (id null). Al
 * terminar bien, recarga las consultas del módulo.
 */
export function useGuardarCompania() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, datos }: { id: string | null; datos: DatosCompania }) =>
      guardarCompania(id, datos),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE_CONFIGURACION }),
  })
}
