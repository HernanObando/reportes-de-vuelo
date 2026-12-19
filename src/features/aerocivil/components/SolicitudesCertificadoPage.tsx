import { useState } from 'react'
import {
  contarPendientes,
  errorDelRechazo,
  ETIQUETA_DEL_ESTADO,
  LARGO_MAXIMO_DEL_MOTIVO,
  ordenarSolicitudes,
} from '@/domain/solicitudesCertificado'
import {
  FIRMA_DE_OTRO_USUARIO,
  useEstadoDeLaFirma,
  useFirmarConContrasena,
} from '@/features/configuracion'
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
import { useAprobarSolicitud, useRechazarSolicitud, useSolicitudes } from '../hooks/useSolicitudes'
import type { SolicitudDeCertificado } from '../types'
import estilos from './aerocivil.module.css'
import { momentoParaMostrar } from './formato'

const periodo = (s: SolicitudDeCertificado) =>
  `${fechaParaMostrar(s.desde)} al ${fechaParaMostrar(s.hasta)}`

/**
 * Dirección → Solicitudes de certificado (Fase 9.3c, solo el Director de operaciones): los
 * pilotos piden su certificado de horas firmado desde «Mis Datos». Aprobar pide la contraseña,
 * genera la certificación con la firma y la guarda como certificado del piloto; rechazar pide un
 * motivo que el piloto ve.
 */
export function SolicitudesCertificadoPage() {
  const solicitudes = useSolicitudes()
  const aprobar = useAprobarSolicitud()
  const rechazar = useRechazarSolicitud()
  const firmar = useFirmarConContrasena()
  const firma = useEstadoDeLaFirma()
  const { avisar } = useAvisos()
  const [aRechazar, setARechazar] = useState<SolicitudDeCertificado | null>(null)
  const [motivo, setMotivo] = useState('')
  const [errorMotivo, setErrorMotivo] = useState<string | null>(null)

  const pedirAprobacion = (s: SolicitudDeCertificado) =>
    firmar.pedir(async (f) => {
      await aprobar.mutateAsync({ solicitud: s, firma: f })
      avisar('exito', `Certificado de ${s.tripulante} firmado y entregado.`)
    }, `Aprobar y firmar el certificado de ${s.tripulante}`)

  const cerrarRechazo = () => {
    setARechazar(null)
    setMotivo('')
    setErrorMotivo(null)
  }

  async function enviarRechazo() {
    if (!aRechazar) return
    const problema = errorDelRechazo(motivo)
    setErrorMotivo(problema)
    if (problema) return
    try {
      await rechazar.mutateAsync({ id: aRechazar.id, motivo })
      avisar('exito', `Solicitud de ${aRechazar.tripulante} rechazada.`)
      cerrarRechazo()
    } catch (e) {
      setErrorMotivo(mensajeDeError(e))
    }
  }

  const lista = solicitudes.data ? ordenarSolicitudes(solicitudes.data) : []
  const pendientes = contarPendientes(lista)
  return (
    <Tarjeta titulo="Solicitudes de certificado firmado">
      <p className={estilos.nota}>
        {pendientes === 0
          ? 'No hay solicitudes pendientes.'
          : `${pendientes} ${pendientes === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'}.`}{' '}
        Al aprobar se genera la certificación de horas del periodo con tu firma y el piloto la
        descarga desde «Mis Datos».
      </p>
      {!firma.hayFirma && (
        <p className={estilos.nota} role="status">
          Para aprobar, sube tu firma en Configuración.
        </p>
      )}
      {firma.hayFirma && !firma.propia && (
        <p className={estilos.nota} role="status">
          {FIRMA_DE_OTRO_USUARIO}: no puedes aprobar con ella. Puedes rechazar.
        </p>
      )}
      {solicitudes.isPending && <Cargando texto="Cargando las solicitudes…" />}
      {solicitudes.isError && (
        <MensajeError
          titulo="No se pudieron cargar las solicitudes"
          mensaje={mensajeDeError(solicitudes.error)}
          alReintentar={() => void solicitudes.refetch()}
        />
      )}
      {solicitudes.isSuccess &&
        (lista.length === 0 ? (
          <EstadoVacio titulo="Todavía no hay solicitudes." />
        ) : (
          <Tabla etiqueta="Solicitudes de certificado firmado">
            <thead>
              <tr>
                <th scope="col">Tripulante</th>
                <th scope="col">Periodo</th>
                <th scope="col">Pedida</th>
                <th scope="col">Motivo</th>
                <th scope="col">Estado</th>
                <th scope="col">Acciones o respuesta</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((s) => (
                <tr key={s.id}>
                  <th scope="row" className={estilos.nombre}>
                    {s.tripulante}
                  </th>
                  <td>{periodo(s)}</td>
                  <td>{momentoParaMostrar(s.creadaEn)}</td>
                  <td>{s.motivo ?? '—'}</td>
                  <td>{ETIQUETA_DEL_ESTADO[s.estado]}</td>
                  <td>
                    {s.estado === 'pendiente' ? (
                      <div className={estilos.acciones}>
                        <Boton
                          tamano="pequeno"
                          disabled={!firma.propia}
                          aria-label={`Aprobar la solicitud de ${s.tripulante} del ${periodo(s)}`}
                          onClick={() => pedirAprobacion(s)}
                        >
                          Aprobar
                        </Boton>
                        <Boton
                          tamano="pequeno"
                          variante="peligro"
                          aria-label={`Rechazar la solicitud de ${s.tripulante} del ${periodo(s)}`}
                          onClick={() => setARechazar(s)}
                        >
                          Rechazar
                        </Boton>
                      </div>
                    ) : (
                      <>
                        {s.resueltaEn ? momentoParaMostrar(s.resueltaEn) : ''}
                        {s.resueltaPor ? ` · ${s.resueltaPor}` : ''}
                        {s.motivoRechazo ? ` · Motivo: ${s.motivoRechazo}` : ''}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        ))}

      <Dialogo
        abierto={aRechazar !== null}
        titulo="Rechazar la solicitud"
        alCerrar={cerrarRechazo}
        cerrable={!rechazar.isPending}
        pie={
          <>
            <Boton variante="secundario" onClick={cerrarRechazo} disabled={rechazar.isPending}>
              Cancelar
            </Boton>
            <Boton
              variante="peligro"
              onClick={() => void enviarRechazo()}
              cargando={rechazar.isPending}
              textoCargando="Rechazando…"
            >
              Rechazar
            </Boton>
          </>
        }
      >
        {aRechazar && (
          <p>
            {aRechazar.tripulante} · {periodo(aRechazar)}
          </p>
        )}
        <CampoTexto
          etiqueta="Motivo del rechazo"
          maxLength={LARGO_MAXIMO_DEL_MOTIVO}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          ayuda="El piloto lo verá en «Mis Datos»."
          error={errorMotivo ?? undefined}
        />
      </Dialogo>
      {firmar.dialogo}
    </Tarjeta>
  )
}
