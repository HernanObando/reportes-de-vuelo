/**
 * Pantalla única de Documentos de Dirección (Fase 9.2b, paridad F5): los archivos adjuntos de
 * los vuelos, de los servicios de mantenimiento, los soportes de certificados y los certificados
 * de las sesiones de simulador (Fase 9.3a) y los soportes de los vuelos externos (Fase 9.3b).
 * Reglas puras.
 */

export type OrigenDeDocumento = 'vuelo' | 'mantenimiento' | 'certificado' | 'simulador' | 'externo'

export const ORIGENES_DE_DOCUMENTO: readonly { valor: OrigenDeDocumento; etiqueta: string }[] = [
  { valor: 'vuelo', etiqueta: 'Vuelo' },
  { valor: 'mantenimiento', etiqueta: 'Mantenimiento' },
  { valor: 'certificado', etiqueta: 'Certificado de tripulante' },
  { valor: 'simulador', etiqueta: 'Simulador' },
  { valor: 'externo', etiqueta: 'Vuelo externo' },
]

export interface DocumentoFiltrable {
  origen: OrigenDeDocumento
  /** Fecha del vuelo, del servicio, de la sesión o del certificado (que puede no tenerla). */
  fecha: string | null
  /** null en los certificados, el simulador y los vuelos externos (su aeronave no es de la flota). */
  aeronaveId: string | null
  /**
   * Piloto y copiloto del vuelo o titular del certificado, la sesión o el vuelo externo; vacío en
   * mantenimiento.
   */
  tripulanteIds: readonly string[]
  nombreArchivo: string
}

/** Cada criterio vacío ('') no filtra. */
export interface FiltroDocumentos {
  /** "AAAA-MM". */
  mes: string
  aeronaveId: string
  tripulanteId: string
  origen: OrigenDeDocumento | ''
}

export const FILTRO_DOCUMENTOS_VACIO: FiltroDocumentos = {
  mes: '',
  aeronaveId: '',
  tripulanteId: '',
  origen: '',
}

/**
 * Documentos que cumplen todos los criterios: los más recientes primero, los que no tienen
 * fecha al final y, a igual fecha, por nombre de archivo.
 */
export function filtrarDocumentos<T extends DocumentoFiltrable>(
  documentos: readonly T[],
  filtro: FiltroDocumentos,
): T[] {
  return documentos
    .filter(
      (d) =>
        (filtro.mes === '' || (d.fecha ?? '').startsWith(`${filtro.mes}-`)) &&
        (filtro.aeronaveId === '' || d.aeronaveId === filtro.aeronaveId) &&
        (filtro.tripulanteId === '' || d.tripulanteIds.includes(filtro.tripulanteId)) &&
        (filtro.origen === '' || d.origen === filtro.origen),
    )
    .sort(
      (a, b) =>
        (b.fecha ?? '').localeCompare(a.fecha ?? '') ||
        a.nombreArchivo.localeCompare(b.nombreArchivo, 'es'),
    )
}
