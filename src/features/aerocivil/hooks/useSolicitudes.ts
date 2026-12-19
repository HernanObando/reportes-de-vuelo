/**
 * Controlador de las solicitudes de certificado firmado y del registro de documentos firmados
 * (Fase 9.3c, ADR-0022). El piloto pide y ve las suyas («Mis Datos»); el Director de operaciones
 * las resuelve y ve el registro (Dirección).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { FirmaDeCarta } from '../services/cartasService'
import { consultarDocumentosFirmados } from '../services/documentosFirmadosService'
import {
  aprobarSolicitud,
  consultarMisSolicitudes,
  consultarSolicitudes,
  crearSolicitud,
  rechazarSolicitud,
} from '../services/solicitudesService'
import type { SolicitudDeCertificado } from '../types'
import { CLAVES_AEROCIVIL } from './useReportesAerocivil'

export function useMisSolicitudes(tripulanteId: string) {
  return useQuery({
    queryKey: [...CLAVES_AEROCIVIL.solicitudes, 'propias', tripulanteId],
    queryFn: () => consultarMisSolicitudes(tripulanteId),
  })
}

export function useSolicitudes() {
  return useQuery({
    queryKey: [...CLAVES_AEROCIVIL.solicitudes, 'todas'],
    queryFn: consultarSolicitudes,
  })
}

function useRefrescar() {
  const cliente = useQueryClient()
  return () => {
    void cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.solicitudes })
    void cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.certificaciones })
    void cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.documentosFirmados })
  }
}

export function useCrearSolicitud() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: ({
      tripulanteId,
      pedido,
    }: {
      tripulanteId: string
      pedido: { desde: string; hasta: string; motivo?: string | null }
    }) => crearSolicitud(tripulanteId, pedido),
    onSettled: refrescar,
  })
}

export function useRechazarSolicitud() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: ({ id, motivo }: { id: string; motivo: string }) => rechazarSolicitud(id, motivo),
    onSettled: refrescar,
  })
}

/** Aprueba con la firma ya descargada (después de confirmar la contraseña). */
export function useAprobarSolicitud() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: ({
      solicitud,
      firma,
    }: {
      solicitud: SolicitudDeCertificado
      firma: FirmaDeCarta
    }) => aprobarSolicitud(solicitud, firma, new Date()),
    onSettled: refrescar,
  })
}

export function useDocumentosFirmados() {
  return useQuery({
    queryKey: CLAVES_AEROCIVIL.documentosFirmados,
    queryFn: consultarDocumentosFirmados,
  })
}
