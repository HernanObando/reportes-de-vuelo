import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAeronaves } from '@/features/mantenimiento'
import { useAeropuertos } from '@/features/direccion'
import { useHoy } from '@/shared/hooks/useHoy'
import { Cargando, EncabezadoPagina, EstadoVacio, MensajeError } from '@/shared/ui'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useDirectorioTripulacion } from '../hooks/useDirectorioTripulacion'
import { useAdjuntosDeVuelo, useVuelo } from '../hooks/useVuelos'
import { FormularioVuelo } from './FormularioVuelo'
import estilos from './vuelos.module.css'

/** Editar un vuelo (director y admin): el mismo formulario del registro, con sus avisos. */
export function EditarVueloPage() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const hoy = useHoy()
  const vuelo = useVuelo(id)
  const adjuntos = useAdjuntosDeVuelo(id)
  const aeronaves = useAeronaves()
  const aeropuertos = useAeropuertos()
  const tripulacion = useDirectorioTripulacion()

  const volver = (
    <Link to={`/historial/${id}`} className={estilos.volver}>
      ← Volver al detalle
    </Link>
  )
  const consultas = [vuelo, adjuntos, aeronaves, aeropuertos, tripulacion]
  const fallida = consultas.find((c) => c.isError)

  if (fallida) {
    return (
      <>
        {volver}
        <MensajeError
          mensaje={mensajeDeError(fallida.error)}
          alReintentar={() => consultas.forEach((c) => void c.refetch())}
        />
      </>
    )
  }
  if (
    !aeronaves.data ||
    !aeropuertos.data ||
    !tripulacion.data ||
    !adjuntos.data ||
    vuelo.isPending
  ) {
    return <Cargando />
  }
  if (vuelo.data === null || vuelo.data === undefined) {
    return (
      <>
        {volver}
        <EstadoVacio titulo="No se encontró el vuelo." />
      </>
    )
  }

  return (
    <>
      {volver}
      <EncabezadoPagina
        titulo="Editar vuelo"
        subtitulo="Al cambiar la fecha o la tripulación, la programación programada de los días anteriores queda como estaba."
      />
      <FormularioVuelo
        key={vuelo.data.id}
        hoy={hoy}
        aeronaves={aeronaves.data}
        aeropuertos={aeropuertos.data}
        tripulacion={tripulacion.data}
        vuelo={vuelo.data}
        adjuntosActuales={adjuntos.data}
        alGuardarCambios={() => navegar(`/historial/${id}`)}
      />
    </>
  )
}
