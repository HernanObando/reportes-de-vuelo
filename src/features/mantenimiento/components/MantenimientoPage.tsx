import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSesion } from '@/features/sesion'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  Boton,
  Cargando,
  DialogoConfirmacion,
  EncabezadoPagina,
  EstadoVacio,
  InsigniaAlerta,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { useAeronaves, useSituacionesDeMantenimiento } from '../hooks/useAeronaves'
import { useEliminarAeronave } from '../hooks/useMutacionesAeronaves'
import type { Aeronave } from '../types'
import { DialogoAeronave } from './DialogoAeronave'
import { duracionParaMostrar, textoEstado, textoIntervalo } from './formato'
import estilos from './mantenimiento.module.css'

const SIN_AERONAVES: Aeronave[] = []

/**
 * Mantenimiento: flota y estado de mantenimiento de cada aeronave (prototipo: mant, avi).
 * Todos los roles la ven; el director y el admin editan; solo el admin agrega y elimina
 * (RLS de aeronaves, ADR-0002). El piloto la ve en solo lectura (P7).
 */
export function MantenimientoPage() {
  const { perfil } = useSesion()
  const rol = perfil?.rol ?? null
  const puedeCrear = rol === 'admin'
  const puedeEditar = rol === 'director' || rol === 'admin'
  const puedeEliminar = rol === 'admin'

  const consulta = useAeronaves()
  const aeronaves = consulta.data ?? SIN_AERONAVES
  const situaciones = useSituacionesDeMantenimiento(aeronaves)
  const eliminar = useEliminarAeronave()
  const { avisar } = useAvisos()
  const [edicion, setEdicion] = useState<{ aeronave?: Aeronave } | null>(null)
  const [porEliminar, setPorEliminar] = useState<Aeronave | null>(null)

  async function confirmarEliminar() {
    if (!porEliminar) return
    try {
      await eliminar.mutateAsync(porEliminar.id)
      avisar('exito', `Se eliminó la aeronave ${porEliminar.matricula}.`)
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
    setPorEliminar(null)
  }

  const nueva = puedeCrear ? <Boton onClick={() => setEdicion({})}>+ Nueva aeronave</Boton> : null

  return (
    <section>
      <EncabezadoPagina
        titulo="Mantenimiento"
        subtitulo="Flota y estado de mantenimiento de cada aeronave."
        acciones={nueva}
      />

      {consulta.isPending && <Cargando texto="Cargando la flota…" />}

      {consulta.isError && (
        <MensajeError
          titulo="No se pudo cargar la flota"
          mensaje={consulta.error.message}
          alReintentar={() => void consulta.refetch()}
        />
      )}

      {consulta.isSuccess && (
        <Tarjeta titulo="Flota">
          <p className={estilos.nota}>
            Horas totales: horas iniciales más el tiempo de vuelo de los vuelos registrados. Estado:
            ámbar cuando falta menos del 10 % del intervalo para el servicio; rojo cuando el
            servicio está vencido.
            {!puedeEditar && ' Consulta en solo lectura.'}
          </p>
          {aeronaves.length === 0 ? (
            <EstadoVacio titulo="Aún no hay aeronaves registradas." accion={nueva}>
              {!puedeCrear && 'El administrador las agrega.'}
            </EstadoVacio>
          ) : (
            <Tabla etiqueta="Flota">
              <thead>
                <tr>
                  <th scope="col">Matrícula</th>
                  <th scope="col">Modelo</th>
                  <th scope="col">Servicio cada</th>
                  <th scope="col">Horas totales</th>
                  <th scope="col">Desde el último servicio</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Servicios</th>
                  {puedeEditar && <th scope="col">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {aeronaves.map((a) => {
                  const s = situaciones.get(a.id)
                  return (
                    <tr key={a.id}>
                      <td className={estilos.matricula}>{a.matricula}</td>
                      <td>{a.modelo ?? <span className={estilos.sinDato}>—</span>}</td>
                      <td>{textoIntervalo(a.intervaloServicioMin)}</td>
                      <td className={estilos.numero}>{s && duracionParaMostrar(s.totalMin)}</td>
                      <td className={estilos.numero}>
                        {s && duracionParaMostrar(s.desdeServicioMin)}
                      </td>
                      <td>
                        {!a.activa ? (
                          <InsigniaAlerta nivel="neutro">Inactiva</InsigniaAlerta>
                        ) : (
                          s && <InsigniaAlerta nivel={s.estado}>{textoEstado(s)}</InsigniaAlerta>
                        )}
                      </td>
                      <td>
                        <Link
                          to={`/mantenimiento/${a.id}`}
                          aria-label={`Servicios de ${a.matricula}`}
                        >
                          Servicios
                        </Link>
                      </td>
                      {puedeEditar && (
                        <td>
                          <div className={estilos.acciones}>
                            <Boton
                              variante="secundario"
                              tamano="pequeno"
                              aria-label={`Editar ${a.matricula}`}
                              onClick={() => setEdicion({ aeronave: a })}
                            >
                              Editar
                            </Boton>
                            {puedeEliminar && (
                              <Boton
                                variante="texto"
                                tamano="pequeno"
                                aria-label={`Eliminar ${a.matricula}`}
                                onClick={() => setPorEliminar(a)}
                              >
                                Eliminar
                              </Boton>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </Tabla>
          )}
        </Tarjeta>
      )}

      {edicion && <DialogoAeronave aeronave={edicion.aeronave} alCerrar={() => setEdicion(null)} />}

      <DialogoConfirmacion
        abierto={porEliminar !== null}
        titulo="Eliminar aeronave"
        textoConfirmar="Eliminar"
        peligroso
        procesando={eliminar.isPending}
        alConfirmar={() => void confirmarEliminar()}
        alCancelar={() => setPorEliminar(null)}
      >
        {`¿Eliminar la aeronave ${porEliminar?.matricula ?? ''}? También se borra su historial de servicios. Esta acción no se puede deshacer. Si tiene vuelos registrados no se puede eliminar: desmarca «Activa».`}
      </DialogoConfirmacion>
    </section>
  )
}
