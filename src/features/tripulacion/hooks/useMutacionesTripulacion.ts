import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  actualizarCertificado,
  actualizarLicencia,
  actualizarTripulante,
  crearCertificado,
  crearLicencia,
  crearTripulante,
  eliminarAdjunto,
  eliminarCertificado,
  eliminarLicencia,
  eliminarTripulante,
  subirAdjunto,
  urlDeAdjunto,
} from '../services/tripulacionService'
import type { Adjunto, DatosCertificado, DatosLicencia, DatosTripulante } from '../types'
import { CLAVE_TRIPULACION } from './claves'

/**
 * Mutación que, al terminar bien, invalida todas las consultas del módulo y espera a que
 * se recarguen (así la pantalla muestra los datos guardados).
 */
function useMutacionTripulacion<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE_TRIPULACION }),
  })
}

export function useCrearTripulante() {
  return useMutacionTripulacion((datos: DatosTripulante) => crearTripulante(datos))
}

export function useActualizarTripulante() {
  return useMutacionTripulacion(({ id, datos }: { id: string; datos: DatosTripulante }) =>
    actualizarTripulante(id, datos),
  )
}

export function useEliminarTripulante() {
  return useMutacionTripulacion((id: string) => eliminarTripulante(id))
}

/** Crea (sin id) o actualiza (con id) una licencia. */
export function useGuardarLicencia() {
  return useMutacionTripulacion(
    ({ tripulanteId, id, datos }: { tripulanteId: string; id?: string; datos: DatosLicencia }) =>
      id ? actualizarLicencia(id, datos) : crearLicencia(tripulanteId, datos),
  )
}

export function useEliminarLicencia() {
  return useMutacionTripulacion((id: string) => eliminarLicencia(id))
}

/** Crea (sin id) o actualiza (con id) un certificado. */
export function useGuardarCertificado() {
  return useMutacionTripulacion(
    async ({
      tripulanteId,
      id,
      datos,
    }: {
      tripulanteId: string
      id?: string
      datos: DatosCertificado
    }) => {
      if (id) await actualizarCertificado(id, datos)
      else await crearCertificado(tripulanteId, datos)
    },
  )
}

export function useEliminarCertificado() {
  return useMutacionTripulacion((id: string) => eliminarCertificado(id))
}

export function useSubirAdjunto() {
  return useMutacionTripulacion(
    ({ certificadoId, archivo }: { certificadoId: string; archivo: File }) =>
      subirAdjunto(certificadoId, archivo),
  )
}

export function useEliminarAdjunto() {
  return useMutacionTripulacion((adjunto: Pick<Adjunto, 'id' | 'ruta'>) => eliminarAdjunto(adjunto))
}

/** URL temporal para ver (sin nombre) o descargar (con nombre) un adjunto. No cambia datos. */
export function useUrlDeAdjunto() {
  return useMutation({
    mutationFn: ({ ruta, nombreDescarga }: { ruta: string; nombreDescarga?: string }) =>
      urlDeAdjunto(ruta, nombreDescarga),
  })
}
