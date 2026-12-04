import { useState } from 'react'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { Boton, DialogoConfirmacion, Tarjeta } from '@/shared/ui'
import { useEliminarLicencia } from '../hooks/useMutacionesTripulacion'
import type { Licencia, Tripulante } from '../types'
import { DialogoLicencia } from './DialogoLicencia'
import estilos from './tripulacion.module.css'

type Edicion = { licencia?: Licencia } | null

function textoLicencia(l: Licencia): string {
  return [l.tipo, l.numero].filter(Boolean).join(' · ')
}

interface SeccionLicenciasProps {
  tripulante: Pick<Tripulante, 'id' | 'licencias'>
  editable: boolean
}

/** Licencias del tripulante (varias, con tipo libre y número). */
export function SeccionLicencias({ tripulante, editable }: SeccionLicenciasProps) {
  const { avisar } = useAvisos()
  const eliminar = useEliminarLicencia()
  const [edicion, setEdicion] = useState<Edicion>(null)
  const [porEliminar, setPorEliminar] = useState<Licencia | null>(null)

  async function confirmarEliminar() {
    if (!porEliminar) return
    try {
      await eliminar.mutateAsync(porEliminar.id)
      avisar('exito', 'Licencia eliminada.')
      setPorEliminar(null)
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  return (
    <Tarjeta
      titulo="Licencias"
      nivel={3}
      acciones={
        editable && (
          <Boton variante="secundario" tamano="pequeno" onClick={() => setEdicion({})}>
            + Agregar licencia
          </Boton>
        )
      }
    >
      {tripulante.licencias.length === 0 ? (
        <p className={estilos.vacio}>Sin licencias registradas.</p>
      ) : (
        <ul className={estilos.lista}>
          {tripulante.licencias.map((l) => (
            <li key={l.id} className={estilos.item}>
              <div className={estilos.itemDatos}>
                <p className={estilos.itemTitulo}>{textoLicencia(l)}</p>
              </div>
              {editable && (
                <div className={estilos.itemAcciones}>
                  <Boton
                    variante="secundario"
                    tamano="pequeno"
                    aria-label={`Editar licencia ${textoLicencia(l)}`}
                    onClick={() => setEdicion({ licencia: l })}
                  >
                    Editar
                  </Boton>
                  <Boton
                    variante="texto"
                    tamano="pequeno"
                    aria-label={`Eliminar licencia ${textoLicencia(l)}`}
                    onClick={() => setPorEliminar(l)}
                  >
                    Eliminar
                  </Boton>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {edicion && (
        <DialogoLicencia
          tripulanteId={tripulante.id}
          licencia={edicion.licencia}
          alCerrar={() => setEdicion(null)}
        />
      )}
      <DialogoConfirmacion
        abierto={porEliminar !== null}
        titulo="Eliminar licencia"
        textoConfirmar="Eliminar"
        peligroso
        procesando={eliminar.isPending}
        alConfirmar={() => void confirmarEliminar()}
        alCancelar={() => setPorEliminar(null)}
      >
        {`¿Eliminar la licencia ${porEliminar ? textoLicencia(porEliminar) : ''}?`}
      </DialogoConfirmacion>
    </Tarjeta>
  )
}
