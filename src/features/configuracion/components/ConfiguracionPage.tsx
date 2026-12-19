import { useSesion } from '@/features/sesion'
import { Cargando, EncabezadoPagina, MensajeError } from '@/shared/ui'
import { useCompania } from '../hooks/useCompania'
import { FormularioCompania } from './FormularioCompania'
import { SeccionFirmaDirector } from './SeccionFirmaDirector'

/**
 * Configuración (admin y director: RequiereRol y RLS de compania). El admin edita los datos de
 * la compañía para las cartas y los datos fijos de cada plantilla (P1). El Director de
 * operaciones ve solo su sección: su nombre y su firma (Fase 9.3c, ADR-0022).
 */
export function ConfiguracionPage() {
  const consulta = useCompania()
  const { perfil } = useSesion()
  const esDirector = perfil?.rol === 'director'
  return (
    <section>
      <EncabezadoPagina
        titulo="Configuración"
        subtitulo={
          esDirector
            ? 'Tu nombre y tu firma para los documentos de la Dirección de Operaciones.'
            : 'Datos de la compañía y de las plantillas de los reportes.'
        }
      />
      {consulta.isPending && <Cargando texto="Cargando los datos de la compañía…" />}
      {consulta.isError && (
        <MensajeError
          titulo="No se pudieron cargar los datos de la compañía"
          mensaje={consulta.error.message}
          alReintentar={() => void consulta.refetch()}
        />
      )}
      {consulta.isSuccess &&
        (esDirector ? (
          <SeccionFirmaDirector compania={consulta.data} />
        ) : (
          <FormularioCompania compania={consulta.data} />
        ))}
    </section>
  )
}
