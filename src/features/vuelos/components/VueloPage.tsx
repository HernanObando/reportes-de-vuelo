import { useAeronaves } from '@/features/mantenimiento'
import { useAeropuertos } from '@/features/direccion'
import { useSesion } from '@/features/sesion'
import { useHoy } from '@/shared/hooks/useHoy'
import { Cargando, EncabezadoPagina, MensajeError } from '@/shared/ui'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useDirectorioTripulacion } from '../hooks/useDirectorioTripulacion'
import { FormularioVuelo } from './FormularioVuelo'
import { SeccionSimulador } from './SeccionSimulador'
import { SeccionVuelosExternos } from './SeccionVuelosExternos'

/**
 * Registrar vuelo (/vuelo). Carga lo que el formulario elige y lo muestra cuando está listo.
 * Debajo, «Registrar vuelo externo» y los vuelos externos (Fase 9.3b), y «Reportar simulador» y
 * las sesiones de simulador (Fase 9.3a).
 */
export function VueloPage() {
  const hoy = useHoy()
  const { cargando: cargandoSesion } = useSesion()
  const aeronaves = useAeronaves()
  const aeropuertos = useAeropuertos()
  const tripulacion = useDirectorioTripulacion()

  const consultas = [aeronaves, aeropuertos, tripulacion]
  const fallida = consultas.find((c) => c.isError)
  // El formulario toma sus valores iniciales (piloto fijo) del perfil: espera a que cargue.
  const lista = !cargandoSesion && aeronaves.data && aeropuertos.data && tripulacion.data

  return (
    <>
      <EncabezadoPagina titulo="Registrar vuelo" />
      {fallida ? (
        <MensajeError
          mensaje={mensajeDeError(fallida.error)}
          alReintentar={() => consultas.forEach((c) => void c.refetch())}
        />
      ) : !lista ? (
        <Cargando />
      ) : (
        <>
          <FormularioVuelo
            hoy={hoy}
            aeronaves={aeronaves.data}
            aeropuertos={aeropuertos.data}
            tripulacion={tripulacion.data}
          />
          <SeccionVuelosExternos hoy={hoy} tripulacion={tripulacion.data} />
          <SeccionSimulador hoy={hoy} tripulacion={tripulacion.data} />
        </>
      )}
    </>
  )
}
