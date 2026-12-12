import type { ReactNode } from 'react'
import type { ArchivoDeExportacion } from '@/domain/exportacionHistorial'
import { useAeronaves } from '@/features/mantenimiento'
import { useHoy } from '@/shared/hooks/useHoy'
import { Cargando, EncabezadoPagina, MensajeError } from '@/shared/ui'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useDirectorioTripulacion } from '../hooks/useDirectorioTripulacion'
import { ListaVuelos } from './ListaVuelos'

interface PaginaDeListaProps {
  titulo: string
  subtitulo?: ReactNode
  rutaBase: string
  conFiltroTripulante: boolean
  /** Sin él no hay «Exportar a Excel» (Mis vuelos: el piloto usa la bitácora en Horas). */
  archivoDeExportacion?: ArchivoDeExportacion
}

/** Carga flota y tripulación y muestra la lista de vuelos con su encabezado. */
export function PaginaDeLista({
  titulo,
  subtitulo,
  rutaBase,
  conFiltroTripulante,
  archivoDeExportacion,
}: PaginaDeListaProps) {
  const hoy = useHoy()
  const aeronaves = useAeronaves()
  const tripulacion = useDirectorioTripulacion()
  const fallida = [aeronaves, tripulacion].find((c) => c.isError)

  return (
    <>
      <EncabezadoPagina titulo={titulo} subtitulo={subtitulo} />
      {fallida ? (
        <MensajeError
          mensaje={mensajeDeError(fallida.error)}
          alReintentar={() => {
            void aeronaves.refetch()
            void tripulacion.refetch()
          }}
        />
      ) : !aeronaves.data || !tripulacion.data ? (
        <Cargando />
      ) : (
        <ListaVuelos
          mesInicial={hoy.slice(0, 7)}
          aeronaves={aeronaves.data}
          tripulacion={tripulacion.data}
          rutaBase={rutaBase}
          conFiltroTripulante={conFiltroTripulante}
          nombreDeLaLista={titulo}
          archivoDeExportacion={archivoDeExportacion}
        />
      )}
    </>
  )
}
