import { useAvisos } from '@/shared/hooks/useAvisos'
import { periodoDeCertificacion } from '@/domain/cartas'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { Boton, Cargando, EstadoVacio, MensajeError, Tarjeta } from '@/shared/ui'
import { useGenerarCertificacion, useTripulantePropio } from '../hooks/useCertificaciones'
import { useFormularioDeCertificacion } from '../hooks/useFormularioDeCertificacion'
import { useMisCertificaciones } from '../hooks/useReportesAerocivil'
import type { CertificacionArchivada } from '../types'
import estilos from './aerocivil.module.css'
import { CamposDeCertificacion } from './CamposDeCertificacion'
import { gruposDeCertificaciones } from './gruposDeCertificaciones'
import { ListaDeArchivados } from './ListaDeArchivados'
import { SolicitudesDelPiloto } from './SolicitudesDelPiloto'

function detalleDeLaPropia(c: CertificacionArchivada) {
  const periodo = periodoDeCertificacion(c.nombre)
  const expedida =
    `expedida el ${fechaParaMostrar(c.fecha)}` +
    (c.firmadaPorElDirector ? ' · firmada por el Director de operaciones' : '')
  if (!periodo) return expedida
  return `${expedida} · periodo del ${fechaParaMostrar(periodo.desde)} al ${fechaParaMostrar(periodo.hasta)}`
}

function MisCertificados({ tripulanteId }: { tripulanteId: string }) {
  const mios = useMisCertificaciones(tripulanteId)
  return (
    <Tarjeta titulo="Mis certificados generados">
      {mios.isPending && <Cargando texto="Cargando tus certificados…" />}
      {mios.isError && (
        <MensajeError
          titulo="No se pudieron cargar tus certificados"
          mensaje={mensajeDeError(mios.error)}
          alReintentar={() => void mios.refetch()}
        />
      )}
      {mios.isSuccess &&
        (mios.data.length === 0 ? (
          <EstadoVacio titulo="Todavía no has generado certificados." />
        ) : (
          <ListaDeArchivados
            etiqueta="Mis certificados por mes"
            grupos={gruposDeCertificaciones(mios.data, detalleDeLaPropia)}
          />
        ))}
    </Tarjeta>
  )
}

/**
 * «Mis Datos»: el piloto o copiloto genera su propia certificación de horas (para cuando el
 * Director de Operaciones no está disponible). Es la misma carta de la Dirección, con la línea
 * «Generado a solicitud del tripulante.» en el pie, sin firma. Además puede pedir el certificado
 * firmado por el Director de operaciones (Fase 9.3c). Debajo, la lista de las que él ha generado
 * y de los firmados que recibió. Quien no es piloto ni copiloto no ve nada.
 */
export function CertificadoPropio({ tripulanteId }: { tripulanteId: string }) {
  const propio = useTripulantePropio(tripulanteId)
  const generar = useGenerarCertificacion()
  const formulario = useFormularioDeCertificacion()
  const { avisar } = useAvisos()

  if (propio.isSuccess && !propio.data) return null

  async function certificar() {
    formulario.intentar()
    if (!propio.data || !formulario.periodoValido) return
    const { desde, hasta, destinatario } = formulario
    try {
      const { archivo, errorAlArchivar } = await generar.mutateAsync({
        pedido: { tripulanteId, desde, hasta, destinatario },
        tripulantes: [propio.data],
        solicitadaPorTripulante: true,
      })
      if (errorAlArchivar) avisar('error', errorAlArchivar)
      else avisar('exito', `Se descargó ${archivo.nombre} y quedó en el archivo.`)
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  return (
    <>
      <Tarjeta titulo="Certificado de horas de vuelo">
        <p className={estilos.nota}>
          Para cuando el Director de Operaciones no esté disponible: tu certificación de horas
          voladas por aeronave en PDF, sin firma. El pie dice que se generó a tu solicitud y queda
          archivada con la fecha y la hora.
        </p>
        {propio.isPending && <Cargando texto="Cargando tus datos…" />}
        {propio.isError && (
          <MensajeError
            titulo="No se pudieron cargar tus datos para el certificado"
            mensaje={mensajeDeError(propio.error)}
            alReintentar={() => void propio.refetch()}
          />
        )}
        <CamposDeCertificacion formulario={formulario} />
        <Boton
          onClick={() => void certificar()}
          disabled={!propio.isSuccess}
          cargando={generar.isPending}
          textoCargando="Generando certificado…"
        >
          Generar certificado de horas
        </Boton>
      </Tarjeta>
      {propio.isSuccess && <SolicitudesDelPiloto tripulanteId={tripulanteId} />}
      {propio.isSuccess && <MisCertificados tripulanteId={tripulanteId} />}
    </>
  )
}
