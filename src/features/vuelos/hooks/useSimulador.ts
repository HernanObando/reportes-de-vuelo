import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  actualizarSesionSimulador,
  eliminarSesionSimulador,
  listarSesionesSimulador,
  registrarSesionSimulador,
  urlDeCertificadoDeSimulador,
} from '../services/simuladorService'
import type { DatosSesionSimulador, SesionSimulador } from '../types'
import { CLAVE_VUELOS, CLAVES } from './claves'

/** Sesiones de simulador que el rol puede ver (RLS). */
export function useSesionesSimulador() {
  return useQuery({ queryKey: CLAVES.simulador, queryFn: listarSesionesSimulador })
}

/**
 * Tras un cambio se refresca todo el módulo de vuelos: la lista de sesiones y la bitácora de
 * Horas, cuya clave empieza por la de vuelos.
 */
function useRefrescar() {
  const cliente = useQueryClient()
  return () => cliente.invalidateQueries({ queryKey: CLAVE_VUELOS })
}

export function useRegistrarSesionSimulador() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: ({ datos, certificado }: { datos: DatosSesionSimulador; certificado: File }) =>
      registrarSesionSimulador(datos, certificado),
    // También si falla: la sesión pudo quedar guardada sin certificado.
    onSettled: refrescar,
  })
}

export function useActualizarSesionSimulador() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: ({
      sesion,
      datos,
      certificado,
    }: {
      sesion: SesionSimulador
      datos: DatosSesionSimulador
      certificado: File | null
    }) => actualizarSesionSimulador(sesion, datos, certificado),
    onSettled: refrescar,
  })
}

export function useEliminarSesionSimulador() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: (sesion: SesionSimulador) => eliminarSesionSimulador(sesion),
    onSuccess: refrescar,
  })
}

/** URL temporal (60 s) de un certificado, para verlo o descargarlo. */
export function useUrlDeCertificadoDeSimulador() {
  return useMutation({
    mutationFn: ({ ruta, nombreDescarga }: { ruta: string; nombreDescarga?: string }) =>
      urlDeCertificadoDeSimulador(ruta, nombreDescarga),
  })
}
