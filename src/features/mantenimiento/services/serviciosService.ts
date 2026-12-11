/**
 * Servicios de mantenimiento realizados (Fase 5.2, ADR-0008): tabla servicios_mantenimiento y
 * sus documentos (tabla adjuntos + bucket mantenimiento-adjuntos). La seguridad la pone la
 * base (RLS): todos los roles leen los servicios; solo el director y el admin registran,
 * editan y eliminan, y solo ellos leen los documentos. La base de servicio de la aeronave la
 * actualizan los triggers (ver ADR-0008). Cada función lanza ErrorDeDatos en español.
 */
import { supabase } from '@/lib/supabase'
import { aErrorDeDatos, exigirFila } from '@/lib/errores'
import {
  borrarArchivosDeStorage,
  quitarAdjunto,
  subirAdjunto,
  urlDeAdjunto,
} from '@/shared/services/adjuntos'
import { listarArchivados } from '@/shared/services/archivados'
import {
  BUCKET_MANTENIMIENTO,
  type AdjuntoDeServicio,
  type DatosServicio,
  type HistorialDeServicios,
  type ResultadoAdjuntosServicio,
  type ServicioMantenimiento,
} from '../types'

const COLUMNAS_SERVICIO = 'id, aeronave_id, fecha, horas_aeronave_min, notas, tipo, created_at'
const MENSAJE_SIN_PERMISO_ADJUNTAR =
  'Solo el director y el administrador pueden adjuntar documentos.'

interface FilaServicio {
  id: string
  aeronave_id: string
  fecha: string
  horas_aeronave_min: number
  notas: string | null
  tipo: string
  created_at: string
}

const deFilaServicio = (f: FilaServicio): ServicioMantenimiento => ({
  id: f.id,
  aeronaveId: f.aeronave_id,
  fecha: f.fecha,
  horasAeronaveMin: f.horas_aeronave_min,
  notas: f.notas,
  tipo: f.tipo === 'ajuste' ? 'ajuste' : 'servicio',
  creadoEn: f.created_at,
})

function aFilaServicio(datos: DatosServicio) {
  return {
    fecha: datos.fecha,
    horas_aeronave_min: datos.horasAeronaveMin,
    notas: datos.notas,
    ...(datos.tipo && { tipo: datos.tipo }),
  }
}

/**
 * Servicios de una aeronave (del más reciente al más antiguo) con sus documentos. Si la base
 * no deja leer los documentos (el piloto), el historial llega igual, sin documentos.
 */
export async function listarServicios(aeronaveId: string): Promise<HistorialDeServicios> {
  const { data, error } = await supabase
    .from('servicios_mantenimiento')
    .select(COLUMNAS_SERVICIO)
    .eq('aeronave_id', aeronaveId)
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw aErrorDeDatos(error)
  const servicios = ((data ?? []) as FilaServicio[]).map(deFilaServicio)

  const adjuntos = new Map<string, AdjuntoDeServicio[]>()
  if (servicios.length > 0) {
    const respuesta = await supabase
      .from('adjuntos')
      .select('id, servicio_id, ruta, nombre_archivo, tipo_mime, tamano_bytes')
      .in(
        'servicio_id',
        servicios.map((s) => s.id),
      )
      .order('created_at')
    if (respuesta.error) throw aErrorDeDatos(respuesta.error)
    for (const a of respuesta.data ?? []) {
      if (!a.servicio_id) continue
      const lista = adjuntos.get(a.servicio_id) ?? []
      lista.push({
        id: a.id,
        servicioId: a.servicio_id,
        ruta: a.ruta,
        nombreArchivo: a.nombre_archivo,
        tipoMime: a.tipo_mime,
        tamanoBytes: a.tamano_bytes,
      })
      adjuntos.set(a.servicio_id, lista)
    }
  }
  const archivados = await listarArchivados(
    'servicio_id',
    servicios.map((s) => s.id),
  )
  return { servicios, adjuntos, archivados }
}

/** ¿La aeronave tiene algún servicio registrado? (entonces su base la fija el más reciente). */
export async function tieneServicios(aeronaveId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('servicios_mantenimiento')
    .select('id')
    .eq('aeronave_id', aeronaveId)
    .limit(1)
  if (error) throw aErrorDeDatos(error)
  return (data ?? []).length > 0
}

/** Registra un servicio. Si es el más reciente, la base pone en sus horas la base de servicio. */
export async function registrarServicio(aeronaveId: string, datos: DatosServicio): Promise<string> {
  const { data, error } = await supabase
    .from('servicios_mantenimiento')
    .insert({ aeronave_id: aeronaveId, ...aFilaServicio(datos) })
    .select('id')
    .single()
  if (error) {
    throw aErrorDeDatos(error, {
      sin_permiso: 'Solo el director y el administrador pueden registrar servicios.',
    })
  }
  return data.id
}

/** Sube los documentos de un servicio ya guardado; los que fallan se informan sin abortar. */
export async function subirAdjuntosDeServicio(
  servicioId: string,
  archivos: readonly File[],
): Promise<ResultadoAdjuntosServicio> {
  const resultado: ResultadoAdjuntosServicio = { subidos: 0, fallidos: [] }
  for (const archivo of archivos) {
    try {
      await subirAdjunto(
        BUCKET_MANTENIMIENTO,
        { columna: 'servicio_id', id: servicioId },
        archivo,
        MENSAJE_SIN_PERMISO_ADJUNTAR,
      )
      resultado.subidos += 1
    } catch (e) {
      resultado.fallidos.push({
        nombre: archivo.name,
        motivo: e instanceof Error ? e.message : 'No se pudo adjuntar el archivo.',
      })
    }
  }
  return resultado
}

/** Guarda los cambios de un servicio (director y admin, por RLS). */
export async function actualizarServicio(id: string, datos: DatosServicio): Promise<void> {
  const { data, error } = await supabase
    .from('servicios_mantenimiento')
    .update(aFilaServicio(datos))
    .eq('id', id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se guardó: el servicio no existe o no tienes permiso para editarlo.')
}

/**
 * Elimina un servicio (director y admin, por RLS). La base borra sus filas de documentos en
 * cascada; aquí se borran después los archivos de Storage. Devuelve cuántos no se pudieron
 * borrar (quedan huérfanos y nadie los ve).
 */
export async function eliminarServicio(id: string): Promise<{ archivosSinBorrar: number }> {
  const { data: docs, error: errorDocs } = await supabase
    .from('adjuntos')
    .select('ruta')
    .eq('servicio_id', id)
  if (errorDocs) throw aErrorDeDatos(errorDocs)
  const { data, error } = await supabase
    .from('servicios_mantenimiento')
    .delete()
    .eq('id', id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se eliminó: el servicio no existe o no tienes permiso para eliminarlo.')
  return borrarArchivosDeStorage(
    BUCKET_MANTENIMIENTO,
    (docs ?? []).map((d) => d.ruta),
  )
}

/** Quita un documento del servicio: su fila y luego el archivo. */
export function quitarAdjuntoDeServicio(adjunto: Pick<AdjuntoDeServicio, 'id' | 'ruta'>) {
  return quitarAdjunto(BUCKET_MANTENIMIENTO, adjunto)
}

/** URL temporal para ver o descargar un documento del servicio. */
export function urlDeAdjuntoDeServicio(ruta: string, nombreDescarga?: string): Promise<string> {
  return urlDeAdjunto(BUCKET_MANTENIMIENTO, ruta, nombreDescarga)
}
