import { useMemo } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  bitacoraDelPiloto,
  errorDelPeriodo,
  limitesDelPeriodo,
  type AeronaveDeBitacora,
  type Bitacora,
  type PeriodoDeBitacora,
} from '@/domain/bitacora'
import { useHorasPrevias } from '@/features/tripulacion'
import { descargarArchivo, TIPO_XLSX } from '@/shared/utils/descargas'
import {
  consultarSesionesDeBitacora,
  consultarVuelosDeBitacora,
  generarExcelDeBitacora,
  unirConAeronaves,
} from '../services/bitacoraService'
import { CLAVES } from './claves'

/**
 * Bitácora del tripulante para el periodo: sus vuelos y sesiones de simulador hasta el último día
 * del periodo, las horas de su última bitácora y la flota. Con un periodo inválido no consulta nada (`bitacora` queda en null).
 * `sinHorasPrevias`: el tripulante no tiene horas de la última bitácora registradas (TOTAL ANTERIOR
 * parte de 0).
 */
export function useBitacora(
  tripulanteId: string,
  periodo: PeriodoDeBitacora,
  aeronaves: readonly AeronaveDeBitacora[],
) {
  const { desde, hasta } =
    errorDelPeriodo(periodo) === null ? limitesDelPeriodo(periodo) : { desde: null, hasta: null }
  const previas = useHorasPrevias(tripulanteId)
  const vuelos = useQuery({
    queryKey: CLAVES.bitacora(tripulanteId, hasta ?? ''),
    queryFn: async () => {
      const [deVuelos, sesiones] = await Promise.all([
        consultarVuelosDeBitacora(tripulanteId, hasta ?? ''),
        consultarSesionesDeBitacora(tripulanteId, hasta ?? ''),
      ])
      return { vuelos: deVuelos, sesiones }
    },
    enabled: hasta !== null,
  })

  const bitacora = useMemo<Bitacora | null>(() => {
    if (desde === null || hasta === null || !vuelos.data || previas.data === undefined) return null
    return bitacoraDelPiloto({
      tripulanteId,
      vuelos: unirConAeronaves(vuelos.data.vuelos, aeronaves),
      sesiones: vuelos.data.sesiones,
      previas: previas.data,
      desde,
      hasta,
    })
  }, [tripulanteId, desde, hasta, vuelos.data, previas.data, aeronaves])

  return {
    bitacora,
    sinHorasPrevias: previas.data === null,
    cargando: hasta !== null && (vuelos.isPending || previas.isPending),
    error: vuelos.error ?? previas.error,
    reintentar: () => {
      void vuelos.refetch()
      void previas.refetch()
    },
  }
}

/** Genera y descarga el Excel de la bitácora. */
export function useDescargarBitacora() {
  return useMutation({
    mutationFn: generarExcelDeBitacora,
    onSuccess: ({ nombre, datos }) => descargarArchivo(nombre, datos, TIPO_XLSX),
  })
}
