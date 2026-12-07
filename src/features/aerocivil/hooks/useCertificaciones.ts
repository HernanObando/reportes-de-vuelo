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

/** El propio piloto o copiloto (la base solo le entrega su ficha); null si no es de esos cargos. */
export function useTripulantePropio(tripulanteId: string) {
  return useQuery({
    queryKey: ['aerocivil', 'certificaciones', 'propia', tripulanteId],
    queryFn: async () =>
      (await consultarTripulantesCertificables()).find((t) => t.id === tripulanteId) ?? null,
  })
}

/** Genera la certificación, la descarga y la archiva. */
export function useGenerarCertificacion() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: async ({
      pedido,
      tripulantes,
      solicitadaPorTripulante = false,
    }: {
      pedido: PedidoDeCertificacion
      tripulantes: readonly TripulanteCertificable[]
      /** La pide el propio tripulante desde «Mis Datos». */
      solicitadaPorTripulante?: boolean
    }): Promise<ResultadoDeArchivo> => {
      const ahora = new Date()
      const archivo = await generarCertificacion(pedido, tripulantes, ahora, {
        solicitadaPorTripulante,
      })
      descargarArchivo(archivo.nombre, archivo.datos, TIPO_PDF)
      const errorAlArchivar = await archivarSinPerder(() =>
        archivarCertificacion(
          archivo,
          fechaEnBogota(ahora),
          solicitadaPorTripulante ? pedido.tripulanteId : undefined,
        ),
      )
      return { archivo, errorAlArchivar }
    },
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.certificaciones }),
  })
}
