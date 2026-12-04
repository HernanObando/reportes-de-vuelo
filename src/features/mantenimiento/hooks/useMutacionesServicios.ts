import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  actualizarServicio,
  eliminarServicio,
  quitarAdjuntoDeServicio,
  registrarServicio,
  subirAdjuntosDeServicio,
  urlDeAdjuntoDeServicio,
} from '../services/serviciosService'
import type {
  AdjuntoDeServicio,
  DatosServicio,
  ResultadoAdjuntosServicio,
  ResultadoGuardadoServicio,
} from '../types'
import { CLAVE_MANTENIMIENTO } from './claves'

/**
 * Mutación que, al terminar (bien o con documentos fallidos), refresca todo el módulo: el
 * historial y también la flota, porque la base de servicio de la aeronave cambia.
 */
function useMutacionServicios<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_MANTENIMIENTO }),
  })
}

const SIN_DOCUMENTOS: ResultadoAdjuntosServicio = { subidos: 0, fallidos: [] }

/** Registra el servicio y sube sus documentos (si el servicio se guarda y un archivo falla, lo informa). */
export function useRegistrarServicio() {
  return useMutacionServicios(
    async (v: {
      aeronaveId: string
      datos: DatosServicio
      archivos: readonly File[]
    }): Promise<ResultadoGuardadoServicio> => {
      const servicioId = await registrarServicio(v.aeronaveId, v.datos)
      const adjuntos =
        v.archivos.length > 0
          ? await subirAdjuntosDeServicio(servicioId, v.archivos)
          : SIN_DOCUMENTOS
      return { servicioId, adjuntos }
    },
  )
}

/** Guarda los cambios, quita los documentos marcados y sube los nuevos. */
export function useActualizarServicio() {
  return useMutacionServicios(
    async (v: {
      id: string
      datos: DatosServicio
      archivos: readonly File[]
      quitar: readonly Pick<AdjuntoDeServicio, 'id' | 'ruta'>[]
    }): Promise<ResultadoGuardadoServicio & { archivosSinBorrar: number }> => {
      await actualizarServicio(v.id, v.datos)
      let archivosSinBorrar = 0
      for (const a of v.quitar)
        archivosSinBorrar += (await quitarAdjuntoDeServicio(a)).archivosSinBorrar
      const adjuntos =
        v.archivos.length > 0 ? await subirAdjuntosDeServicio(v.id, v.archivos) : SIN_DOCUMENTOS
      return { servicioId: v.id, adjuntos, archivosSinBorrar }
    },
  )
}

export function useEliminarServicio() {
  return useMutacionServicios((id: string) => eliminarServicio(id))
}

/** URL temporal de un documento; no cambia datos, así que no refresca nada. */
export function useUrlDeAdjuntoDeServicio() {
  return useMutation({
    mutationFn: (v: { ruta: string; nombreDescarga?: string }) =>
      urlDeAdjuntoDeServicio(v.ruta, v.nombreDescarga),
  })
}
