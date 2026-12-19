import { useState } from 'react'
import {
  ETIQUETA_DEL_ESTADO,
  errorDeLaSolicitud,
  LARGO_MAXIMO_DEL_MOTIVO,
} from '@/domain/solicitudesCertificado'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  Boton,
  Cargando,
  CampoTexto,
  Dialogo,
  EstadoVacio,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { useFormularioDeCertificacion } from '../hooks/useFormularioDeCertificacion'
import { useUrlDeArchivo } from '../hooks/useReportesAerocivil'
import { useCrearSolicitud, useMisSolicitudes } from '../hooks/useSolicitudes'
import type { SolicitudDeCertificado } from '../types'
import estilos from './aerocivil.module.css'
import { momentoParaMostrar } from './formato'

const periodo = (s: Pick<SolicitudDeCertificado, 'desde' | 'hasta'>) =>
  `${fechaParaMostrar(s.desde)} al ${fechaParaMostrar(s.hasta)}`

function Respuesta({ s }: { s: SolicitudDeCertificado }) {
  if (s.estado === 'pendiente') return <>Esperando al Director de operaciones.</>
  const cuando = s.resueltaEn ? momentoParaMostrar(s.resueltaEn) : ''
  const quien = s.resueltaPor ? ` por ${s.resueltaPor}` : ''
  if (s.estado === 'rechazada') {
    return (
      <>
        Rechazada el {cuando}
        {quien}. <strong>Motivo:</strong> {s.motivoRechazo}
      </>
    )
  }
  return (
    <>
      Aprobada el {cuando}
      {quien}.
    </>
  )
}

/**
 * «Mis Datos» (Fase 9.3c, ADR-0022): el piloto o copiloto pide su certificado de horas firmado
 * por el Director de operaciones (periodo y motivo opcional) y ve sus solicitudes: pendiente,
 * aprobada (descarga el certificado firmado) o rechazada (con el motivo).
 */
export function SolicitudesDelPiloto({ tripulanteId }: { tripulanteId: string }) {
  const solicitudes = useMisSolicitudes(tripulanteId)
  const crear = useCrearSolicitud()
  const url = useUrlDeArchivo()
  const formulario = useFormularioDeCertificacion()
  const { avisar } = useAvisos()
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)

  const cerrar = () => {
    setAbierto(false)
    setMotivo('')
    setError(null)
  }

  async function enviar() {
    const pedido = { desde: formulario.desde, hasta: formulario.hasta, motivo }
    const problema = errorDeLaSolicitud(pedido)
    if (problema) {
      setError(problema)
      return
    }
    try {
      await crear.mutateAsync({ tripulanteId, pedido })
      avisar('exito', 'Solicitud enviada al Director de operaciones.')
      cerrar()
    } catch (e) {
      setError(mensajeDeError(e))
    }
  }

  async function descargar(s: SolicitudDeCertificado) {
    if (!s.documento) return
    try {
      const enlace = await url.mutateAsync({
        ruta: s.documento.ruta,
        nombreDescarga: s.documento.nombre,
      })
      window.location.assign(enlace)
    } catch (e) {
      avisar('error', mensajeDeError(e))
    }
  }

  return (
    <Tarjeta titulo="Certificado firmado por el Director de operaciones">
      <p className={estilos.nota}>
        Pide tu certificado de horas con la firma del Director de operaciones. Cuando lo apruebe, lo
        descargas aquí; si lo rechaza, verás el motivo.
      </p>
      <Boton onClick={() => setAbierto(true)}>Solicitar certificado firmado</Boton>

      {solicitudes.isPending && <Cargando texto="Cargando tus solicitudes…" />}
      {solicitudes.isError && (
        <MensajeError
          titulo="No se pudieron cargar tus solicitudes"
          mensaje={mensajeDeError(solicitudes.error)}
          alReintentar={() => void solicitudes.refetch()}
        />
      )}
      {solicitudes.isSuccess &&
        (solicitudes.data.length === 0 ? (
          <EstadoVacio titulo="Todavía no has pedido certificados firmados." />
        ) : (
          <Tabla etiqueta="Mis solicitudes de certificado firmado">
            <thead>
              <tr>
                <th scope="col">Periodo</th>
                <th scope="col">Pedida</th>
                <th scope="col">Motivo</th>
                <th scope="col">Estado</th>
                <th scope="col">Respuesta</th>
                <th scope="col">Certificado</th>
              </tr>
            </thead>
            <tbody>
              {solicitudes.data.map((s) => (
                <tr key={s.id}>
                  <td>{periodo(s)}</td>
                  <td>{momentoParaMostrar(s.creadaEn)}</td>
                  <td>{s.motivo ?? '—'}</td>
                  <td>{ETIQUETA_DEL_ESTADO[s.estado]}</td>
                  <td>
                    <Respuesta s={s} />
                  </td>
                  <td>
                    {s.documento ? (
                      <Boton
                        variante="secundario"
                        tamano="pequeno"
                        aria-label={`Descargar el certificado firmado del ${periodo(s)}`}
                        onClick={() => void descargar(s)}
                      >
                        Descargar
                      </Boton>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        ))}

      <Dialogo
        abierto={abierto}
        titulo="Solicitar certificado firmado"
        alCerrar={cerrar}
        cerrable={!crear.isPending}
        pie={
          <>
            <Boton variante="secundario" onClick={cerrar} disabled={crear.isPending}>
              Cancelar
            </Boton>
            <Boton
              onClick={() => void enviar()}
              cargando={crear.isPending}
              textoCargando="Enviando…"
            >
              Enviar solicitud
            </Boton>
          </>
        }
      >
        <div className={estilos.periodo}>
          <CampoTexto
            etiqueta="Desde"
            type="date"
            value={formulario.desde}
            onChange={(e) => formulario.setDesde(e.target.value)}
          />
          <CampoTexto
            etiqueta="Hasta"
            type="date"
            value={formulario.hasta}
            onChange={(e) => formulario.setHasta(e.target.value)}
          />
        </div>
        <CampoTexto
          etiqueta="Motivo (opcional)"
          maxLength={LARGO_MAXIMO_DEL_MOTIVO}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Ej. para la renovación de la licencia"
        />
        {error && (
          <p className={estilos.error} role="alert">
            {error}
          </p>
        )}
      </Dialogo>
    </Tarjeta>
  )
}
