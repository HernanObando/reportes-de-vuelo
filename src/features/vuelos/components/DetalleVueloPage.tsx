import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { formatearDuracion } from '@/domain/tiempos'
import { useAeronaves } from '@/features/mantenimiento'
import { useAvisos } from '@/shared/hooks/useAvisos'
import {
  Boton,
  Cargando,
  DialogoConfirmacion,
  DocumentosArchivados,
  EncabezadoPagina,
  EnlaceBoton,
  EstadoVacio,
  MensajeError,
  Tarjeta,
} from '@/shared/ui'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useDirectorioTripulacion } from '../hooks/useDirectorioTripulacion'
import { useEliminarVuelo, useUrlDeAdjunto } from '../hooks/useMutacionesVuelo'
import { useAdjuntosDeVuelo, useArchivadosDeVuelo, useVuelo } from '../hooks/useVuelos'
import type { AdjuntoDeVuelo } from '../types'
import { etiquetaTipoVuelo, textoCombustible, textoCondiciones } from './formato'
import estilos from './vuelos.module.css'

interface DetalleVueloPageProps {
  /** Ruta de la lista a la que se vuelve: "/historial" o "/mis-vuelos". */
  rutaLista: string
  /** Director y admin: pueden editar y eliminar. El piloto solo ve. */
  puedeGestionar: boolean
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className={estilos.dato}>
      <dt>{etiqueta}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** Detalle de un vuelo: datos, combustible, documentos (ver/descargar) y, si se puede, acciones. */
export function DetalleVueloPage({ rutaLista, puedeGestionar }: DetalleVueloPageProps) {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const { avisar } = useAvisos()
  const vuelo = useVuelo(id)
  const adjuntos = useAdjuntosDeVuelo(id)
  const archivados = useArchivadosDeVuelo(id)
  const aeronaves = useAeronaves()
  const tripulacion = useDirectorioTripulacion()
  const url = useUrlDeAdjunto()
  const eliminar = useEliminarVuelo()
  const [confirmando, setConfirmando] = useState(false)

  const volver = (
    <Link to={rutaLista} className={estilos.volver}>
      ← Volver a la lista
    </Link>
  )

  if (vuelo.isError) {
    return (
      <>
        {volver}
        <MensajeError
          mensaje={mensajeDeError(vuelo.error)}
          alReintentar={() => void vuelo.refetch()}
        />
      </>
    )
  }
  if (vuelo.isPending || !aeronaves.data || !tripulacion.data) return <Cargando />
  if (vuelo.data === null) {
    return (
      <>
        {volver}
        <EstadoVacio titulo="No se encontró el vuelo.">
          Pudo haberse eliminado o no tienes permiso para verlo.
        </EstadoVacio>
      </>
    )
  }

  const v = vuelo.data
  const matricula = aeronaves.data.find((a) => a.id === v.aeronaveId)?.matricula ?? '—'
  const nombre = (idT: string | null) =>
    idT === null ? '—' : (tripulacion.data.find((t) => t.id === idT)?.nombre ?? '—')

  async function ver(a: AdjuntoDeVuelo) {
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

  async function descargar(a: AdjuntoDeVuelo) {
    try {
      window.location.assign(
        await url.mutateAsync({ ruta: a.ruta, nombreDescarga: a.nombreArchivo }),
      )
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  async function confirmarEliminar() {
    try {
      const r = await eliminar.mutateAsync(v.id)
      avisar('exito', 'Vuelo eliminado.')
      if (r.archivosSinBorrar > 0) {
        avisar(
          'info',
          'El vuelo se eliminó, pero no se pudieron borrar sus documentos del almacenamiento (quedan ocultos).',
        )
      }
      navegar(rutaLista)
    } catch (error) {
      setConfirmando(false)
      avisar('error', mensajeDeError(error))
    }
  }

  return (
    <>
      {volver}
      <EncabezadoPagina
        titulo={`Vuelo del ${fechaParaMostrar(v.fecha)} · ${matricula}`}
        subtitulo={`${v.origen} → ${v.destino}`}
        acciones={
          puedeGestionar && (
            <>
              <EnlaceBoton to={`${rutaLista}/${v.id}/editar`} variante="secundario">
                Editar
              </EnlaceBoton>
              <Boton variante="peligro" onClick={() => setConfirmando(true)}>
                Eliminar
              </Boton>
            </>
          )
        }
      />

      <Tarjeta titulo="Datos del vuelo">
        <dl className={estilos.datos}>
          <Dato etiqueta="Fecha">{fechaParaMostrar(v.fecha)}</Dato>
          <Dato etiqueta="Aeronave">{matricula}</Dato>
          <Dato etiqueta="Tipo de vuelo">{etiquetaTipoVuelo(v)}</Dato>
          <Dato etiqueta="Hoja N°">{v.numeroHoja ?? '—'}</Dato>
          <Dato etiqueta="Piloto">{nombre(v.pilotoId)}</Dato>
          <Dato etiqueta="Copiloto">{nombre(v.copilotoId)}</Dato>
          <Dato etiqueta="Operador">{v.operador ?? '—'}</Dato>
          <Dato etiqueta="Origen">{v.origen}</Dato>
          <Dato etiqueta="Destino">{v.destino}</Dato>
        </dl>
      </Tarjeta>

      <Tarjeta titulo="Tiempos">
        <dl className={estilos.datos}>
          <Dato etiqueta="Encendido">{v.horaEncendido || '—'}</Dato>
          <Dato etiqueta="Apagado">{v.horaApagado || '—'}</Dato>
          <Dato etiqueta="Despegue">{v.horaDespegue || '—'}</Dato>
          <Dato etiqueta="Aterrizaje">{v.horaAterrizaje || '—'}</Dato>
          <Dato etiqueta="Tiempo total">{formatearDuracion(v.tiempoTotalMin)}</Dato>
          <Dato etiqueta="Tiempo de vuelo">{formatearDuracion(v.tiempoVueloMin)}</Dato>
          <Dato etiqueta="Visual e instrumentos">{textoCondiciones(v)}</Dato>
        </dl>
      </Tarjeta>

      <Tarjeta titulo="Combustible">
        <p>{textoCombustible(v.combustible)}</p>
      </Tarjeta>

      <Tarjeta titulo="Documentos">
        {adjuntos.isError ? (
          <MensajeError
            mensaje={mensajeDeError(adjuntos.error)}
            alReintentar={() => void adjuntos.refetch()}
          />
        ) : adjuntos.isPending ? (
          <Cargando />
        ) : adjuntos.data.length === 0 ? (
          (archivados.data ?? []).length === 0 && <p>Sin documentos adjuntos.</p>
        ) : (
          <ul className={estilos.listaArchivos} aria-label="Documentos del vuelo">
            {adjuntos.data.map((a) => (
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
        {archivados.isError ? (
          <MensajeError
            mensaje={mensajeDeError(archivados.error)}
            alReintentar={() => void archivados.refetch()}
          />
        ) : (
          <DocumentosArchivados
            archivados={archivados.data ?? []}
            etiqueta="Documentos archivados del vuelo"
          />
        )}
      </Tarjeta>

      <Tarjeta titulo="Observaciones">
        <p className={estilos.textoLibre}>{v.observaciones ?? 'Sin observaciones.'}</p>
      </Tarjeta>

      <DialogoConfirmacion
        abierto={confirmando}
        titulo="Eliminar vuelo"
        textoConfirmar="Eliminar vuelo"
        peligroso
        procesando={eliminar.isPending}
        alConfirmar={() => void confirmarEliminar()}
        alCancelar={() => setConfirmando(false)}
      >
        <p>
          ¿Eliminar el vuelo del {fechaParaMostrar(v.fecha)} de {matricula} ({v.origen} →{' '}
          {v.destino}) y sus documentos? No se puede deshacer.
        </p>
        <p>
          Las horas de la aeronave y de los tripulantes se recalculan. La programación programada de
          ese día queda como estaba.
        </p>
      </DialogoConfirmacion>
    </>
  )
}
