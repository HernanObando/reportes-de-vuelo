import { useMemo, useState } from 'react'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  Boton,
  CampoTexto,
  Cargando,
  DialogoConfirmacion,
  EstadoVacio,
  InsigniaAlerta,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import {
  useAeropuertos,
  useCambiarActivoAeropuerto,
  useEliminarAeropuerto,
} from '../hooks/useAeropuertos'
import type { Aeropuerto } from '../types'
import { DialogoAeropuerto } from './DialogoAeropuerto'
import { coincideBusqueda, estaSinDescripcion } from './formato'
import estilos from './direccion.module.css'

const SIN_AEROPUERTOS: Aeropuerto[] = []

/**
 * Aeropuertos (Dirección: director y admin, como la RLS de aeropuertos). Lista editable que
 * reemplaza la lista fija AIRPORTS del prototipo (P2): buscar, crear, editar, activar o
 * desactivar y eliminar si ningún vuelo lo usa.
 */
export function AeropuertosPage() {
  const consulta = useAeropuertos()
  const cambiarActivo = useCambiarActivoAeropuerto()
  const eliminar = useEliminarAeropuerto()
  const { avisar } = useAvisos()
  const [busqueda, setBusqueda] = useState('')
  const [edicion, setEdicion] = useState<{ aeropuerto?: Aeropuerto } | null>(null)
  const [porEliminar, setPorEliminar] = useState<Aeropuerto | null>(null)

  const todos = consulta.data ?? SIN_AEROPUERTOS
  const sinDescripcion = todos.filter(estaSinDescripcion).length
  const visibles = useMemo(
    () => todos.filter((a) => coincideBusqueda(a, busqueda)),
    [todos, busqueda],
  )

  async function alternarActivo(a: Aeropuerto) {
    try {
      await cambiarActivo.mutateAsync({ id: a.id, activo: !a.activo })
      avisar(
        'exito',
        a.activo ? `${a.codigoOaci} quedó inactivo.` : `${a.codigoOaci} quedó activo.`,
      )
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  async function confirmarEliminar() {
    if (!porEliminar) return
    try {
      await eliminar.mutateAsync(porEliminar)
      avisar('exito', `Se eliminó ${porEliminar.codigoOaci}.`)
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
    setPorEliminar(null)
  }

  const nuevo = <Boton onClick={() => setEdicion({})}>+ Nuevo aeropuerto</Boton>

  return (
    <>
      {consulta.isPending && <Cargando texto="Cargando aeropuertos…" />}

      {consulta.isError && (
        <MensajeError
          titulo="No se pudieron cargar los aeropuertos"
          mensaje={consulta.error.message}
          alReintentar={() => void consulta.refetch()}
        />
      )}

      {consulta.isSuccess && (
        <Tarjeta titulo={`Aeropuertos (${todos.length})`} acciones={nuevo}>
          <p className={estilos.nota}>
            Aeropuertos que se sugieren como origen y destino al registrar un vuelo. Los inactivos
            no se sugieren. Un aeropuerto que ya usan los vuelos no se puede eliminar ni cambiar de
            código: desactívalo. Si al registrar un vuelo se escribe un código que no está aquí, se
            crea solo con la descripción «Sin descripción».
          </p>
          {sinDescripcion > 0 && (
            <p className={estilos.avisoSinDescripcion} role="status">
              {sinDescripcion === 1
                ? 'Hay 1 aeropuerto sin descripción'
                : `Hay ${sinDescripcion} aeropuertos sin descripción`}
              : se crearon al registrar vuelos. Usa «Editar» para ponerles el nombre.
            </p>
          )}
          {todos.length === 0 ? (
            <EstadoVacio titulo="Aún no hay aeropuertos registrados." accion={nuevo} />
          ) : (
            <>
              <CampoTexto
                className={estilos.buscar}
                etiqueta="Buscar"
                type="search"
                placeholder="Código, nombre o ciudad"
                autoComplete="off"
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
              />
              {visibles.length === 0 ? (
                <p className={estilos.vacio}>{`Ningún aeropuerto coincide con «${busqueda}».`}</p>
              ) : (
                <Tabla etiqueta="Aeropuertos">
                  <thead>
                    <tr>
                      <th scope="col">Código OACI</th>
                      <th scope="col">Descripción</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((a) => (
                      <tr
                        key={a.id}
                        className={estaSinDescripcion(a) ? estilos.filaSinDescripcion : undefined}
                      >
                        <td className={estilos.codigo}>{a.codigoOaci}</td>
                        <td>
                          {estaSinDescripcion(a) ? (
                            <InsigniaAlerta nivel="ambar">Sin descripción</InsigniaAlerta>
                          ) : (
                            a.descripcion
                          )}
                        </td>
                        <td>
                          {a.activo ? (
                            'Activo'
                          ) : (
                            <InsigniaAlerta nivel="neutro">Inactivo</InsigniaAlerta>
                          )}
                        </td>
                        <td>
                          <div className={estilos.acciones}>
                            <Boton
                              variante="secundario"
                              tamano="pequeno"
                              aria-label={`Editar ${a.codigoOaci}`}
                              onClick={() => setEdicion({ aeropuerto: a })}
                            >
                              Editar
                            </Boton>
                            <Boton
                              variante="secundario"
                              tamano="pequeno"
                              aria-label={`${a.activo ? 'Desactivar' : 'Activar'} ${a.codigoOaci}`}
                              disabled={cambiarActivo.isPending}
                              onClick={() => void alternarActivo(a)}
                            >
                              {a.activo ? 'Desactivar' : 'Activar'}
                            </Boton>
                            <Boton
                              variante="texto"
                              tamano="pequeno"
                              aria-label={`Eliminar ${a.codigoOaci}`}
                              onClick={() => setPorEliminar(a)}
                            >
                              Eliminar
                            </Boton>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Tabla>
              )}
            </>
          )}
        </Tarjeta>
      )}

      {edicion && (
        <DialogoAeropuerto aeropuerto={edicion.aeropuerto} alCerrar={() => setEdicion(null)} />
      )}

      <DialogoConfirmacion
        abierto={porEliminar !== null}
        titulo="Eliminar aeropuerto"
        textoConfirmar="Eliminar"
        peligroso
        procesando={eliminar.isPending}
        alConfirmar={() => void confirmarEliminar()}
        alCancelar={() => setPorEliminar(null)}
      >
        {`¿Eliminar ${porEliminar?.codigoOaci ?? ''} (${porEliminar?.descripcion ?? ''})? Esta acción no se puede deshacer.`}
      </DialogoConfirmacion>
    </>
  )
}
