import { useSesion } from '@/features/sesion'
import { Cargando, EncabezadoPagina, EstadoVacio, MensajeError } from '@/shared/ui'
import { useTripulante } from '../hooks/useTripulantes'
import { FichaTripulante } from './FichaTripulante'

/**
 * Ficha propia del piloto, en solo lectura (ADR-0002, P9). La base solo le entrega su
 * ficha, sus licencias, sus certificados y los adjuntos de estos (RLS).
 */
export function MiFichaPage() {
  const { perfil } = useSesion()
  const tripulanteId = perfil?.tripulanteId ?? null
  const consulta = useTripulante(tripulanteId)

  let contenido
  if (!tripulanteId) {
    contenido = <EstadoVacio titulo="Tu usuario no está vinculado a una ficha de tripulante." />
  } else if (consulta.isPending) {
    contenido = <Cargando texto="Cargando tu ficha…" />
  } else if (consulta.isError) {
    contenido = (
      <MensajeError
        titulo="No se pudo cargar tu ficha"
        mensaje={consulta.error.message}
        alReintentar={() => void consulta.refetch()}
      />
    )
  } else if (!consulta.data) {
    contenido = <EstadoVacio titulo="No se encontró tu ficha de tripulante." />
  } else {
    contenido = <FichaTripulante tripulante={consulta.data} editable={false} />
  }

  return (
    <section>
      <EncabezadoPagina
        titulo="Mi ficha"
        subtitulo="Tus licencias, certificados y cursos. Para corregir un dato, avisa a Dirección."
      />
      {contenido}
    </section>
  )
}
