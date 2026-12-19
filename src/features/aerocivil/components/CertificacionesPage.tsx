import { useState } from 'react'
import {
  useFirmarConContrasena,
  useIncluirFirma,
  type FirmaDescargada,
} from '@/features/configuracion'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { Boton, Cargando, CampoSeleccion, EstadoVacio, MensajeError, Tarjeta } from '@/shared/ui'
import { useGenerarCertificacion, useTripulantesCertificables } from '../hooks/useCertificaciones'
import { useFormularioDeCertificacion } from '../hooks/useFormularioDeCertificacion'
import { useCertificacionesArchivadas } from '../hooks/useReportesAerocivil'
import type { CertificacionArchivada } from '../types'
import estilos from './aerocivil.module.css'
import { CamposDeCertificacion } from './CamposDeCertificacion'
import { gruposDeCertificaciones } from './gruposDeCertificaciones'
import { ListaDeArchivados } from './ListaDeArchivados'

const CARGO = { piloto: 'Piloto', copiloto: 'Copiloto' } as const

const detalleParaDireccion = (c: CertificacionArchivada) =>
  `expedida el ${fechaParaMostrar(c.fecha)}` +
  (c.solicitadaPorTripulante ? ' · Generada por el tripulante' : '') +
  (c.firmadaPorElDirector ? ' · Firmada a solicitud del tripulante' : '')

function CertificacionesArchivadas() {
  const archivadas = useCertificacionesArchivadas()
  return (
    <Tarjeta titulo="Certificaciones archivadas">
      {archivadas.isPending && <Cargando texto="Cargando las certificaciones…" />}
      {archivadas.isError && (
        <MensajeError
          titulo="No se pudieron cargar las certificaciones"
          mensaje={mensajeDeError(archivadas.error)}
          alReintentar={() => void archivadas.refetch()}
        />
      )}
      {archivadas.isSuccess &&
        (archivadas.data.length === 0 ? (
          <EstadoVacio titulo="Todavía no hay certificaciones archivadas." />
        ) : (
          <ListaDeArchivados
            etiqueta="Certificaciones archivadas por mes"
            grupos={gruposDeCertificaciones(archivadas.data, detalleParaDireccion)}
          />
        ))}
    </Tarjeta>
  )
}

/**
 * Dirección → Certificaciones (Fase 7.3, director y admin): carta de certificación de horas de
 * vuelo de un piloto o copiloto en un periodo (horas voladas por aeronave, en tiempo total),
 * con la carta de la compañía. Cada certificación se descarga y queda archivada.
 */
export function CertificacionesPage() {
  const tripulantes = useTripulantesCertificables()
  const generar = useGenerarCertificacion()
  const { avisar } = useAvisos()
  const [tripulanteId, setTripulanteId] = useState('')
  const formulario = useFormularioDeCertificacion()
  // Firma del Director de operaciones (Fase 9.3c): el admin no ve la casilla.
  const firma = useIncluirFirma()
  const firmar = useFirmarConContrasena()

  const errorTripulante =
    formulario.intentado && !tripulanteId ? 'Elige el piloto o copiloto.' : undefined

  async function generarCon(conFirma?: FirmaDescargada) {
    if (!tripulantes.data) return
    const { desde, hasta, destinatario } = formulario
    const { archivo, errorAlArchivar } = await generar.mutateAsync({
      pedido: { tripulanteId, desde, hasta, destinatario },
      tripulantes: tripulantes.data,
      firma: conFirma,
    })
    if (errorAlArchivar) avisar('error', errorAlArchivar)
    else
      avisar(
        'exito',
        `Se descargó ${archivo.nombre}${conFirma ? ' con tu firma' : ''} y quedó en el archivo.`,
      )
  }

  function certificar() {
    formulario.intentar()
    if (!tripulantes.data || !tripulanteId || !formulario.periodoValido) return
    if (firma.incluir) {
      firmar.pedir((f) => generarCon(f), 'Firmar la certificación')
      return
    }
    generarCon().catch((error: unknown) => avisar('error', mensajeDeError(error)))
  }

  const opciones = [
    { valor: '', etiqueta: 'Elige el piloto o copiloto' },
    ...(tripulantes.data ?? []).map((t) => ({
      valor: t.id,
      etiqueta: `${t.nombre} · ${CARGO[t.cargo]}${t.activo ? '' : ' (inactivo)'}`,
    })),
  ]

  return (
    <>
      <Tarjeta titulo="Certificaciones · Horas de vuelo">
        <p className={estilos.nota}>
          Carta de certificación de horas de vuelo en PDF con la carta de la compañía: horas voladas
          por aeronave en el periodo (tiempo total, encendido a apagado), con el documento de
          identidad y la licencia del tablero de tripulación.
        </p>
        {tripulantes.isPending && <Cargando texto="Cargando pilotos y copilotos…" />}
        {tripulantes.isError && (
          <MensajeError
            titulo="No se pudieron cargar los pilotos y copilotos"
            mensaje={mensajeDeError(tripulantes.error)}
            alReintentar={() => void tripulantes.refetch()}
          />
        )}
        <CamposDeCertificacion formulario={formulario}>
          <CampoSeleccion
            etiqueta="Piloto o copiloto"
            opciones={opciones}
            value={tripulanteId}
            onChange={(e) => setTripulanteId(e.target.value)}
            error={errorTripulante}
            disabled={!tripulantes.isSuccess}
          />
        </CamposDeCertificacion>
        {firma.casilla}
        <Boton
          onClick={() => certificar()}
          disabled={!tripulantes.isSuccess}
          cargando={generar.isPending}
          textoCargando="Generando certificación…"
        >
          Generar certificación (PDF)
        </Boton>
      </Tarjeta>
      <CertificacionesArchivadas />
      {firmar.dialogo}
    </>
  )
}
