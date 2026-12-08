import { PaginaDeLista } from './PaginaDeLista'

/** Historial de todos los vuelos (director y admin): filtros, totales y detalle. */
export function HistorialPage() {
  return (
    <PaginaDeLista
      titulo="Historial de vuelos"
      subtitulo="Todos los vuelos registrados. Entra a uno para ver su detalle, editarlo o eliminarlo."
      rutaBase="/historial"
      conFiltroTripulante
      archivoDeExportacion="historial-de-vuelos"
    />
  )
}
