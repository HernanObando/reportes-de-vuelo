/**
 * Documentos adjuntos en Storage + tabla adjuntos, compartidos por tripulación (soportes de
 * certificados), vuelos (documentos del vuelo), sesiones de simulador (su certificado, Fase 9.3a),
 * vuelos externos (su soporte, Fase 9.3b) y servicios de mantenimiento. Decisión de Darío (Fase 4.1, ADR-0006): la
 * lógica de subida vive aquí y no se copia en cada módulo. Funciones de datos: las usan los
 * services de los módulos, nunca los componentes. Lanzan ErrorDeDatos con mensaje en español.
 */
import { supabase } from '@/lib/supabase'
import { aErrorDeDatos, ErrorDeDatos, exigirFila } from '@/lib/errores'
import { nombreDeArchivoSeguro } from '@/lib/archivos'
import {
  MENSAJE_ARCHIVO_GRANDE,
  MENSAJE_TIPO_NO_PERMITIDO,
  problemaDeArchivo,
} from '@/shared/utils/archivos'

/** Dueño del adjunto: la columna de adjuntos que lo enlaza y el id de su fila. */
export interface DuenoDeAdjunto {
  columna:
    'certificado_id' | 'vuelo_id' | 'servicio_id' | 'sesion_simulador_id' | 'vuelo_externo_id'
  id: string
}

/** Duración de las URL firmadas para ver o descargar un adjunto. */
const SEGUNDOS_URL_FIRMADA = 60

/**
 * Borra archivos de Storage. Devuelve cuántos no se pudieron borrar (quedan huérfanos: sin
 * fila en adjuntos nadie los ve). No lanza.
 */
export async function borrarArchivosDeStorage(
  bucket: string,
  rutas: readonly string[],
): Promise<{ archivosSinBorrar: number }> {
  if (rutas.length === 0) return { archivosSinBorrar: 0 }
  try {
    const { data, error } = await supabase.storage.from(bucket).remove([...rutas])
    if (error) return { archivosSinBorrar: rutas.length }
    return { archivosSinBorrar: Math.max(0, rutas.length - (data?.length ?? 0)) }
  } catch {
    return { archivosSinBorrar: rutas.length }
  }
}

/**
 * Sube un documento: primero el archivo a Storage (<id del dueño>/<uuid>-<nombre seguro>) y
 * luego su fila en adjuntos. Si la fila falla, intenta borrar el archivo. Rechaza antes de
 * subir lo que no sea PDF, JPG o PNG y lo que pase de 10 MB (el bucket tiene las mismas
 * restricciones: src/shared/utils/archivos.ts).
 */
export async function subirAdjunto(
  bucket: string,
  dueno: DuenoDeAdjunto,
  archivo: File,
  mensajeSinPermiso = 'No tienes permiso para adjuntar archivos.',
): Promise<void> {
  const problema = problemaDeArchivo(archivo)
  if (problema === 'tipo') throw new ErrorDeDatos('tipo_no_permitido', MENSAJE_TIPO_NO_PERMITIDO)
  if (problema === 'tamano') throw new ErrorDeDatos('archivo_grande', MENSAJE_ARCHIVO_GRANDE)

  const ruta = `${dueno.id}/${crypto.randomUUID()}-${nombreDeArchivoSeguro(archivo.name)}`
  const { error: errorSubida } = await supabase.storage
    .from(bucket)
    .upload(ruta, archivo, { upsert: false })
  if (errorSubida) {
    throw aErrorDeDatos(errorSubida, {
      sin_permiso: mensajeSinPermiso,
      archivo_grande: MENSAJE_ARCHIVO_GRANDE,
      tipo_no_permitido: MENSAJE_TIPO_NO_PERMITIDO,
    })
  }
  const { error } = await supabase.from('adjuntos').insert({
    bucket,
    vuelo_id: dueno.columna === 'vuelo_id' ? dueno.id : null,
    servicio_id: dueno.columna === 'servicio_id' ? dueno.id : null,
    certificado_id: dueno.columna === 'certificado_id' ? dueno.id : null,
    sesion_simulador_id: dueno.columna === 'sesion_simulador_id' ? dueno.id : null,
    vuelo_externo_id: dueno.columna === 'vuelo_externo_id' ? dueno.id : null,
    ruta,
    nombre_archivo: archivo.name,
    tipo_mime: archivo.type || null,
    tamano_bytes: archivo.size,
  })
  if (error) {
    await borrarArchivosDeStorage(bucket, [ruta])
    throw aErrorDeDatos(error, { sin_permiso: mensajeSinPermiso })
  }
}

/** Quita un adjunto: primero su fila y luego el archivo. */
export async function quitarAdjunto(
  bucket: string,
  adjunto: { id: string; ruta: string },
): Promise<{ archivosSinBorrar: number }> {
  const { data, error } = await supabase.from('adjuntos').delete().eq('id', adjunto.id).select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se quitó: el archivo no existe o no tienes permiso para quitarlo.')
  return borrarArchivosDeStorage(bucket, [adjunto.ruta])
}

/**
 * URL temporal (60 s) para ver un adjunto o, con `nombreDescarga`, para descargarlo con ese
 * nombre. Storage solo la entrega si RLS deja leer el archivo.
 */
export async function urlDeAdjunto(
  bucket: string,
  ruta: string,
  nombreDescarga?: string,
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(
      ruta,
      SEGUNDOS_URL_FIRMADA,
      nombreDescarga ? { download: nombreDescarga } : undefined,
    )
  if (error) throw aErrorDeDatos(error, { no_encontrado: 'El archivo ya no existe.' })
  return data.signedUrl
}
