import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { baseDeServicioTrasCambio, servicioMasReciente } from '@/domain/mantenimiento'
import { useSesion } from '@/features/sesion'
import { useAvisos } from '@/shared/hooks/useAvisos'
import {
  Boton,
  CampoSeleccion,
  Cargando,
  DialogoConfirmacion,
  DocumentosArchivados,
  EncabezadoPagina,
  EstadoVacio,
  InsigniaAlerta,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useAeronaves, useSituacionesDeMantenimiento } from '../hooks/useAeronaves'
import { useEliminarServicio, useUrlDeAdjuntoDeServicio } from '../hooks/useMutacionesServicios'
import { useServicios } from '../hooks/useServicios'
import type { AdjuntoDeServicio, Aeronave, ServicioMantenimiento } from '../types'
import { DialogoServicio } from './DialogoServicio'
import {
  duracionParaMostrar,
  NOMBRE_DEL_TIPO_DE_SERVICIO,
  OPCIONES_FILTRO_DE_TIPO,
  textoEstado,
  textoIntervalo,
} from './formato'
import estilos from './mantenimiento.module.css'

const SIN_AERONAVES: Aeronave[] = []

/**
 * Servicios de una aeronave: estado, historial (del más reciente al más antiguo) con documentos
 * y, para el director y el admin, registrar, editar y eliminar. El piloto lo ve en solo lectura
 * (P7); los documentos solo los ven el director y el admin (RLS de adjuntos y de Storage).
 */
export function ServiciosAeronavePage() {
  const { aeronaveId = '' } = useParams()
  const { perfil } = useSesion()
  const puedeGestionar = perfil?.rol === 'director' || perfil?.rol === 'admin'
  const { avisar } = useAvisos()

  const flota = useAeronaves()
  const aeronaves = flota.data ?? SIN_AERONAVES
  const situaciones = useSituacionesDeMantenimiento(aeronaves)
  const historial = useServicios(aeronaveId)
  const url = useUrlDeAdjuntoDeServicio()
  const eliminar = useEliminarServicio()

  const [registrando, setRegistrando] = useState(false)
  const [editando, setEditando] = useState<ServicioMantenimiento | null>(null)
  const [porEliminar, setPorEliminar] = useState<ServicioMantenimiento | null>(null)
  const [filtroDeTipo, setFiltroDeTipo] = useState('')

  const aeronave = aeronaves.find((a) => a.id === aeronaveId)
  const situacion = aeronave ? situaciones.get(aeronave.id) : undefined
  const servicios = useMemo(() => historial.data?.servicios ?? [], [historial.data])
  const masReciente = servicioMasReciente(servicios)
  // El filtro solo cambia lo que se ve: la base de servicio y los avisos usan todo el historial.
  const visibles = servicios.filter((s) => filtroDeTipo === '' || s.tipo === filtroDeTipo)

  const volver = (
    <Link to="/mantenimiento" className={estilos.volver}>
      ← Volver a la flota
    </Link>
  )

  if (flota.isError || historial.isError) {
    return (
      <>
        {volver}
        <MensajeError
          mensaje={mensajeDeError(flota.error ?? historial.error)}
          alReintentar={() => {
            void flota.refetch()
            void historial.refetch()
          }}
        />
      </>
    )
  }
  if (flota.isPending || historial.isPending) return <Cargando />
  if (!aeronave || !situacion) {
    return (
      <>
        {volver}
        <EstadoVacio titulo="No se encontró la aeronave." />
      </>
    )
  }

  async function ver(a: AdjuntoDeServicio) {
    // La ventana se abre antes de pedir la URL para que el navegador no la bloquee.
    const ventana = window.open('', '_blank')
    if (ventana) ventana.opener = null
    try {
      const enlace = await url.mutateAsync({ ruta: a.ruta })
      if (ventana) ventana.location.href = enlace
      else window.location.assign(enlace)
    } catch (error) {
      ventana?.close()
      avisar('error', mensajeDeError(error))
    }
  }

  async function descargar(a: AdjuntoDeServicio) {
    try {
      window.location.assign(
        await url.mutateAsync({ ruta: a.ruta, nombreDescarga: a.nombreArchivo }),
      )
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  /** Qué pasará con la base de servicio al eliminar este servicio (misma regla que la base). */
  function textoAlEliminar(s: ServicioMantenimiento): string {
    const restantes = servicios.filter((x) => x.id !== s.id)
    const base = [
      `¿Eliminar el servicio del ${fechaParaMostrar(s.fecha)}? También se borran sus documentos. Esta acción no se puede deshacer.`,
    ]
    if (masReciente?.id === s.id) {
      if (restantes.length === 0) {
        base.push(
          `Es el único servicio: la base de servicio de ${aeronave?.matricula} vuelve a su base inicial (${duracionParaMostrar(aeronave?.servicioBaseInicialMin ?? 0)}), la que tenía antes de registrar servicios.`,
        )
      } else {
        base.push(
          `Es el servicio más reciente: la base de servicio pasará a las horas del anterior (${duracionParaMostrar(baseDeServicioTrasCambio(restantes, aeronave?.servicioBaseInicialMin ?? 0))}).`,
        )
      }
    } else {
      base.push('No es el más reciente: la base de servicio no cambia.')
    }
    return base.join(' ')
  }

  async function confirmarEliminar() {
    if (!porEliminar) return
    try {
      const r = await eliminar.mutateAsync(porEliminar.id)
      avisar('exito', 'Servicio eliminado.')
      if (r.archivosSinBorrar > 0) {
        avisar(
          'info',
          'El servicio se eliminó, pero no se pudieron borrar sus documentos del almacenamiento (quedan ocultos).',
        )
      }
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
    setPorEliminar(null)
  }

  const registrar = puedeGestionar ? (
    <Boton onClick={() => setRegistrando(true)}>Registrar servicio realizado</Boton>
  ) : null

  return (
    <section>
      {volver}
      <EncabezadoPagina
        titulo={`Servicios · ${aeronave.matricula}`}
        subtitulo={aeronave.modelo ?? undefined}
        acciones={registrar}
      />

      <Tarjeta titulo="Estado de mantenimiento">
        <div className={estilos.resumen}>
          <span>
            Servicio cada <strong>{textoIntervalo(aeronave.intervaloServicioMin)}</strong>
          </span>
          <span>
            Horas totales <strong>{duracionParaMostrar(situacion.totalMin)}</strong>
          </span>
          <span>
            Desde el último servicio{' '}
            <strong>{duracionParaMostrar(situacion.desdeServicioMin)}</strong>
          </span>
          {aeronave.activa ? (
            <InsigniaAlerta nivel={situacion.estado}>{textoEstado(situacion)}</InsigniaAlerta>
          ) : (
            <InsigniaAlerta nivel="neutro">Inactiva</InsigniaAlerta>
          )}
        </div>
        {!puedeGestionar && <p className={estilos.nota}>Consulta en solo lectura.</p>}
      </Tarjeta>

      <Tarjeta titulo="Historial de servicios">
        {servicios.length === 0 ? (
          <EstadoVacio
            titulo="Aún no hay servicios registrados para esta aeronave."
            accion={registrar}
          />
        ) : (
          <>
            <CampoSeleccion
              className={estilos.filtro}
              etiqueta="Mostrar"
              opciones={OPCIONES_FILTRO_DE_TIPO}
              value={filtroDeTipo}
              onChange={(e) => setFiltroDeTipo(e.target.value)}
            />
            {visibles.length === 0 ? (
              <p className={estilos.nota}>No hay registros de ese tipo en el historial.</p>
            ) : (
              <Tabla etiqueta="Servicios realizados">
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Tipo</th>
                    <th scope="col">Horas de la aeronave</th>
                    <th scope="col">Notas</th>
                    <th scope="col">Documentos</th>
                    {puedeGestionar && <th scope="col">Acciones</th>}
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((s) => {
                    const docs = historial.data?.adjuntos.get(s.id) ?? []
                    const archivados = historial.data?.archivados.get(s.id) ?? []
                    return (
                      <tr key={s.id}>
                        <td className={estilos.numero}>{fechaParaMostrar(s.fecha)}</td>
                        <td>
                          {s.tipo === 'ajuste' ? (
                            <InsigniaAlerta nivel="neutro">
                              {NOMBRE_DEL_TIPO_DE_SERVICIO.ajuste}
                            </InsigniaAlerta>
                          ) : (
                            NOMBRE_DEL_TIPO_DE_SERVICIO.servicio
                          )}
                        </td>
                        <td className={estilos.numero}>
                          {duracionParaMostrar(s.horasAeronaveMin)}
                        </td>
                        <td className={estilos.notasCelda}>
                          {s.notas ?? <span className={estilos.sinDato}>—</span>}
                        </td>
                        <td>
                          {!puedeGestionar ? (
                            <span className={estilos.sinDato}>Solo director y administrador</span>
                          ) : docs.length === 0 && archivados.length === 0 ? (
                            <span className={estilos.sinDato}>—</span>
                          ) : (
                            <>
                              {docs.length > 0 && (
                                <ul
                                  className={estilos.documentos}
                                  aria-label={`Documentos del ${fechaParaMostrar(s.fecha)}`}
                                >
                                  {docs.map((a) => (
                                    <li key={a.id}>
                                      <span>{a.nombreArchivo}</span>
                                      <span>
                                        <Boton
                                          variante="texto"
                                          tamano="pequeno"
                                          aria-label={`Ver ${a.nombreArchivo}`}
                                          onClick={() => void ver(a)}
                                        >
                                          Ver
                                        </Boton>
                                        <Boton
                                          variante="texto"
                                          tamano="pequeno"
                                          aria-label={`Descargar ${a.nombreArchivo}`}
                                          onClick={() => void descargar(a)}
                                        >
                                          Descargar
                                        </Boton>
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              <DocumentosArchivados
                                archivados={archivados}
                                etiqueta={`Documentos archivados del ${fechaParaMostrar(s.fecha)}`}
                              />
                            </>
                          )}
                        </td>
                        {puedeGestionar && (
                          <td>
                            <div className={estilos.acciones}>
                              <Boton
                                variante="secundario"
                                tamano="pequeno"
                                aria-label={`Editar el servicio del ${fechaParaMostrar(s.fecha)}`}
                                onClick={() => setEditando(s)}
                              >
                                Editar
                              </Boton>
                              <Boton
                                variante="texto"
                                tamano="pequeno"
                                aria-label={`Eliminar el servicio del ${fechaParaMostrar(s.fecha)}`}
                                onClick={() => setPorEliminar(s)}
                              >
                                Eliminar
                              </Boton>
                            </div>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </Tabla>
            )}
          </>
        )}
      </Tarjeta>

      {registrando && (
        <DialogoServicio
          aeronaveId={aeronave.id}
          matricula={aeronave.matricula}
          totalMin={situacion.totalMin}
          alCerrar={() => setRegistrando(false)}
        />
      )}
      {editando && (
        <DialogoServicio
          aeronaveId={aeronave.id}
          matricula={aeronave.matricula}
          totalMin={situacion.totalMin}
          servicio={editando}
          adjuntos={historial.data?.adjuntos.get(editando.id) ?? []}
          alCerrar={() => setEditando(null)}
        />
      )}
      <DialogoConfirmacion
        abierto={porEliminar !== null}
        titulo="Eliminar servicio"
        textoConfirmar="Eliminar"
        peligroso
        procesando={eliminar.isPending}
        alConfirmar={() => void confirmarEliminar()}
        alCancelar={() => setPorEliminar(null)}
      >
        {porEliminar ? textoAlEliminar(porEliminar) : ''}
      </DialogoConfirmacion>
    </section>
  )
}
