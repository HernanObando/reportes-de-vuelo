import { Link, useNavigate } from 'react-router-dom'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { Tarjeta } from '@/shared/ui'
import { useCrearTripulante } from '../hooks/useMutacionesTripulacion'
import { TRIPULANTE_NUEVO } from '../types'
import { FormularioTripulante } from './FormularioTripulante'
import estilos from './tripulacion.module.css'

/**
 * Alta de un tripulante: primero los datos generales; al crearlo se abre su ficha para
 * agregar licencias, certificados y adjuntos (cada ítem con su diálogo).
 */
export function NuevoTripulantePage() {
  const crear = useCrearTripulante()
  const navigate = useNavigate()
  const { avisar } = useAvisos()

  return (
    <>
      <Link to=".." className={estilos.volver}>
        ← Volver al tablero
      </Link>
      <Tarjeta titulo="Nuevo tripulante">
        <FormularioTripulante
          inicial={TRIPULANTE_NUEVO}
          textoGuardar="Crear tripulante"
          procesando={crear.isPending}
          error={crear.error?.message}
          alGuardar={async (datos) => {
            const id = await crear.mutateAsync(datos)
            avisar('exito', 'Tripulante creado. Ahora puedes agregar licencias y certificados.')
            navigate(`../${id}`, { relative: 'path', replace: true })
          }}
        />
      </Tarjeta>
    </>
  )
}
