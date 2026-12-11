/**
 * Constancias de los documentos archivados fuera de la app (Fase 9.2d, ADR-0018), compartidas
 * por vuelos, mantenimiento y tripulación. Funciones de datos: las usan los services de los
 * módulos, nunca los componentes. Qué filas se ven lo decide la base (RLS: director, admin y el
 * piloto las de sus vuelos y certificados).
 */
import { aErrorDeDatos } from '@/lib/errores'
import { supabase } from '@/lib/supabase'
import type { DocumentoArchivado } from '@/shared/utils/archivados'
import type { DuenoDeAdjunto } from './adjuntos'

type ColumnaDelDueno = DuenoDeAdjunto['columna']

/**
 * Constancias por id de dueño (vuelo, servicio o certificado), de la más antigua a la más
 * reciente. Con `ids` solo las de esos dueños; sin `ids`, todas las de esa columna.
 */
export async function listarArchivados(
  columna: ColumnaDelDueno,
  ids?: readonly string[],
): Promise<Map<string, DocumentoArchivado[]>> {
  const porDueno = new Map<string, DocumentoArchivado[]>()
  if (ids && ids.length === 0) return porDueno
  const consulta = supabase
    .from('adjuntos_archivados')
    .select('id, vuelo_id, servicio_id, certificado_id, nombre_archivo, paquete_nombre, created_at')
  const { data, error } = await (
    ids ? consulta.in(columna, [...ids]) : consulta.not(columna, 'is', null)
  ).order('created_at')
  if (error) throw aErrorDeDatos(error)
  for (const fila of data ?? []) {
    const duenoId = fila[columna]
    if (!duenoId) continue
    porDueno.set(duenoId, [
      ...(porDueno.get(duenoId) ?? []),
      {
        id: fila.id,
        duenoId,
        nombreArchivo: fila.nombre_archivo,
        paqueteNombre: fila.paquete_nombre,
        archivadoEn: fila.created_at,
      },
    ])
  }
  return porDueno
}
