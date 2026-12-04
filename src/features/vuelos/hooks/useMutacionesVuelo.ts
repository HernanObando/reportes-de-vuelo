import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CLAVE_MANTENIMIENTO } from '@/features/mantenimiento'
import {
  actualizarVuelo,
  eliminarVuelo,
  quitarAdjuntoDeVuelo,
  subirAdjuntosDeVuelo,
  urlDeAdjuntoDeVuelo,
} from '../services/vuelosService'
import type { AdjuntoDeVuelo, DatosVuelo, ResultadoAdjuntos } from '../types'
import { CLAVE_VUELOS } from './claves'

/** Un vuelo cambió: se refrescan sus listas y las horas de las aeronaves (Mantenimiento). */
function useRefrescarTrasCambio() {
  const cliente = useQueryClient()
  return () =>
    Promise.all([
      cliente.invalidateQueries({ queryKey: CLAVE_VUELOS }),
      cliente.invalidateQueries({ queryKey: CLAVE_MANTENIMIENTO }),
    ])
}

interface EntradaEdicion {
  vueloId: string
  datos: DatosVuelo
  /** Documentos nuevos para agregar. */
  archivos: readonly File[]
  /** Documentos existentes que se quitan. */
  quitar: readonly AdjuntoDeVuelo[]
}

export interface ResultadoEdicion {
  adjuntos: ResultadoAdjuntos
  /** Documentos que no se pudieron quitar. */
  sinQuitar: string[]
}

/**
 * Guarda los cambios del vuelo y, si se guardó, agrega y quita sus documentos. Un documento
 * que falla no deshace el vuelo: el resultado lo lista.
 */
export function useActualizarVuelo() {
  const refrescar = useRefrescarTrasCambio()
  return useMutation<ResultadoEdicion, Error, EntradaEdicion>({
    mutationFn: async ({ vueloId, datos, archivos, quitar }) => {
      await actualizarVuelo(vueloId, datos)
      const adjuntos = await subirAdjuntosDeVuelo(vueloId, archivos)
      const sinQuitar: string[] = []
      for (const a of quitar) {
        try {
          await quitarAdjuntoDeVuelo(a)
        } catch {
          sinQuitar.push(a.nombreArchivo)
        }
      }
      return { adjuntos, sinQuitar }
    },
    onSuccess: refrescar,
  })
}

/** Elimina un vuelo y sus documentos. */
export function useEliminarVuelo() {
  const refrescar = useRefrescarTrasCambio()
  return useMutation({
    mutationFn: (vueloId: string) => eliminarVuelo(vueloId),
    onSuccess: refrescar,
  })
}

/** URL temporal (60 s) de un documento, para verlo o descargarlo. */
export function useUrlDeAdjunto() {
  return useMutation({
    mutationFn: ({ ruta, nombreDescarga }: { ruta: string; nombreDescarga?: string }) =>
      urlDeAdjuntoDeVuelo(ruta, nombreDescarga),
  })
}
