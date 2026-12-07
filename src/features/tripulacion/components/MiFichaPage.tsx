import { CertificadoPropio } from '@/features/aerocivil'
import { useSesion } from '@/features/sesion'
import { Cargando, EncabezadoPagina, EstadoVacio, MensajeError } from '@/shared/ui'
import { useTripulante } from '../hooks/useTripulantes'
import { FichaTripulante } from './FichaTripulante'

/**
 * «Mis Datos» del piloto (ADR-0002, P9): su ficha en solo lectura y su certificado de horas. La
 * base solo le entrega su ficha, sus licencias, sus certificados y los adjuntos de estos (RLS).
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
    contenido = (
      <>
        <FichaTripulante tripulante={consulta.data} editable={false} />
        <CertificadoPropio tripulanteId={tripulanteId} />
      </>
    )
  }

  return (
    <section>
      <EncabezadoPagina
        titulo="Mis Datos"
        subtitulo="Tus licencias, certificados y cursos. Para corregir un dato, avisa a Dirección."
      />
      {contenido}
    </section>
  )
}
