import { Cargando, EncabezadoPagina, MensajeError } from '@/shared/ui'
import { useCompania } from '../hooks/useCompania'
import { FormularioCompania } from './FormularioCompania'

/**
 * Configuración (solo admin: RequiereRol y RLS de compania). Datos de la compañía para las
 * cartas y datos fijos de cada plantilla (P1).
 */
export function ConfiguracionPage() {
  const consulta = useCompania()
  return (
    <section>
      <EncabezadoPagina
        titulo="Configuración"
        subtitulo="Datos de la compañía y de las plantillas de los reportes."
      />
      {consulta.isPending && <Cargando texto="Cargando los datos de la compañía…" />}
      {consulta.isError && (
        <MensajeError
          titulo="No se pudieron cargar los datos de la compañía"
          mensaje={consulta.error.message}
          alReintentar={() => void consulta.refetch()}
        />
      )}
      {consulta.isSuccess && <FormularioCompania compania={consulta.data} />}
    </section>
  )
}
