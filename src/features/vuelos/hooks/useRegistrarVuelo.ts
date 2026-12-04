import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CLAVE_MANTENIMIENTO } from '@/features/mantenimiento'
import { CLAVE_VUELOS } from './claves'
import { registrarVuelo, subirAdjuntosDeVuelo } from '../services/vuelosService'
import type { DatosVuelo, VueloRegistrado } from '../types'

interface EntradaRegistro {
  datos: DatosVuelo
  archivos: readonly File[]
}

/**
 * Guarda el vuelo y, si se guardó, sube sus documentos. Si algún documento falla, el vuelo
 * queda guardado y el resultado lista los que no se adjuntaron (no se lanza error). Refresca las
 * horas de las aeronaves (módulo mantenimiento).
 */
export function useRegistrarVuelo() {
  const cliente = useQueryClient()
  return useMutation<VueloRegistrado, Error, EntradaRegistro>({
    mutationFn: async ({ datos, archivos }) => {
      const vueloId = await registrarVuelo(datos)
      const adjuntos = await subirAdjuntosDeVuelo(vueloId, archivos)
      return { vueloId, adjuntos }
    },
    onSuccess: () =>
      Promise.all([
        cliente.invalidateQueries({ queryKey: CLAVE_VUELOS }),
        cliente.invalidateQueries({ queryKey: CLAVE_MANTENIMIENTO }),
      ]),
  })
}
