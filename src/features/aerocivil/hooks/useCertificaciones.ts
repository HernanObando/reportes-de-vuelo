/**
 * Controlador de Dirección → Certificaciones (Fase 7.3, ADR-0012): pilotos y copilotos con sus
 * datos, generación de la carta de certificación de horas (se descarga y se archiva como
 * documento nuevo) y lista de las certificaciones archivadas.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fechaEnBogota } from '@/domain/tiempos'
import { descargarArchivo, TIPO_PDF } from '@/shared/utils/descargas'
import { archivarCertificacion } from '../services/archivoService'
import { consultarTripulantesCertificables, generarCertificacion } from '../services/cartasService'
import type { PedidoDeCertificacion, ResultadoDeArchivo, TripulanteCertificable } from '../types'
import { archivarSinPerder, CLAVES_AEROCIVIL } from './useReportesAerocivil'

const CLAVE_TRIPULANTES = ['aerocivil', 'certificaciones', 'tripulantes'] as const

/** Pilotos y copilotos que se pueden certificar. */
export function useTripulantesCertificables() {
  return useQuery({ queryKey: CLAVE_TRIPULANTES, queryFn: consultarTripulantesCertificables })
}

/** Genera la certificación, la descarga y la archiva. */
export function useGenerarCertificacion() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: async ({
      pedido,
      tripulantes,
    }: {
      pedido: PedidoDeCertificacion
      tripulantes: readonly TripulanteCertificable[]
    }): Promise<ResultadoDeArchivo> => {
      const ahora = new Date()
      const archivo = await generarCertificacion(pedido, tripulantes, ahora)
      descargarArchivo(archivo.nombre, archivo.datos, TIPO_PDF)
      const errorAlArchivar = await archivarSinPerder(() =>
        archivarCertificacion(archivo, fechaEnBogota(ahora)),
      )
      return { archivo, errorAlArchivar }
    },
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.certificaciones }),
  })
}
