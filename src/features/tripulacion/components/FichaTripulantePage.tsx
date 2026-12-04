import { Link, useNavigate, useParams } from 'react-router-dom'
import { Cargando, EstadoVacio, MensajeError } from '@/shared/ui'
import { useTripulante } from '../hooks/useTripulantes'
import { FichaTripulante } from './FichaTripulante'
import estilos from './tripulacion.module.css'

/** Ficha de un tripulante en Dirección (director y admin): edición completa. */
export function FichaTripulantePage() {
  const { id } = useParams<{ id: string }>()
  const consulta = useTripulante(id)
  const navigate = useNavigate()

  let contenido
  if (consulta.isPending) contenido = <Cargando texto="Cargando ficha…" />
  else if (consulta.isError) {
    contenido = (
      <MensajeError
        titulo="No se pudo cargar la ficha"
        mensaje={consulta.error.message}
        alReintentar={() => void consulta.refetch()}
      />
    )
  } else if (!consulta.data) {
    contenido = <EstadoVacio titulo="El tripulante no existe o fue eliminado." />
  } else {
    contenido = (
      <FichaTripulante
        tripulante={consulta.data}
        editable
        alEliminado={() => navigate('..', { replace: true })}
      />
    )
  }

  return (
    <>
      <Link to=".." className={estilos.volver}>
        ← Volver al tablero
      </Link>
      {contenido}
    </>
  )
}
