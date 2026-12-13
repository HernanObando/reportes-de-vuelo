/**
 * Sesiones de simulador (Fase 9.3a, ADR-0019): tabla sesiones_simulador y su certificado en
 * adjuntos (bucket simulador-certificados). Mismos permisos que los vuelos, por RLS: el piloto
 * ve y reporta las suyas; director y admin ven, editan y borran todas.
 */
import { supabase } from '@/lib/supabase'
import { aErrorDeDatos, ErrorDeDatos, exigirFila } from '@/lib/errores'
import {
  borrarArchivosDeStorage,
  quitarAdjunto,
  subirAdjunto,
  urlDeAdjunto,
} from '@/shared/services/adjuntos'
import {
  MENSAJE_ARCHIVO_GRANDE,
  MENSAJE_TIPO_NO_PERMITIDO,
  problemaDeArchivo,
} from '@/shared/utils/archivos'
import {
  BUCKET_SIMULADOR,
  MAXIMO_FILAS_API,
  type CertificadoDeSesion,
  type DatosSesionSimulador,
  type SesionSimulador,
} from '../types'

const MENSAJE_SIN_PERMISO = 'Solo puedes reportar tus propias sesiones de simulador.'
const MENSAJE_SIN_PERMISO_CERTIFICADO =
  'No tienes permiso para adjuntar el certificado de esta sesión.'

const aFila = (d: DatosSesionSimulador) => ({
  tripulante_id: d.tripulanteId,
  fecha: d.fecha,
  tiempo_min: d.tiempoMin,
  equipo: d.equipo,
})

/** Sesiones por fecha descendente, cada una con sus certificados. */
export async function listarSesionesSimulador(): Promise<SesionSimulador[]> {
  const { data, error } = await supabase
    .from('sesiones_simulador')
    .select('id, tripulante_id, fecha, tiempo_min, equipo')
    .order('fecha', { ascending: false })
    .order('id')
    .limit(MAXIMO_FILAS_API)
  if (error) throw aErrorDeDatos(error)
  const sesiones = data ?? []
  const porSesion = new Map<string, CertificadoDeSesion[]>()
  if (sesiones.length > 0) {
    const { data: adjuntos, error: errorAdjuntos } = await supabase
      .from('adjuntos')
      .select('id, sesion_simulador_id, ruta, nombre_archivo')
      .in(
        'sesion_simulador_id',
        sesiones.map((s) => s.id),
      )
      .order('created_at')
    if (errorAdjuntos) throw aErrorDeDatos(errorAdjuntos)
    for (const a of adjuntos ?? []) {
      if (!a.sesion_simulador_id) continue
      const lista = porSesion.get(a.sesion_simulador_id) ?? []
      lista.push({ id: a.id, ruta: a.ruta, nombreArchivo: a.nombre_archivo })
      porSesion.set(a.sesion_simulador_id, lista)
    }
  }
  return sesiones.map((s) => ({
    id: s.id,
    tripulanteId: s.tripulante_id,
    fecha: s.fecha,
    tiempoMin: s.tiempo_min,
    equipo: s.equipo,
    certificados: porSesion.get(s.id) ?? [],
  }))
}

/**
 * Reporta una sesión con su certificado (obligatorio). El archivo se revisa antes de guardar. La
 * carpeta del archivo es el id de la sesión, así que primero se guarda la sesión y después se
 * sube el certificado; si la subida falla, se intenta borrar la sesión (el director y el admin
 * pueden; el piloto no, por RLS) y el mensaje dice en qué quedó.
 */
export async function registrarSesionSimulador(
  datos: DatosSesionSimulador,
  certificado: File,
): Promise<void> {
  const problema = problemaDeArchivo(certificado)
  if (problema === 'tipo') throw new ErrorDeDatos('tipo_no_permitido', MENSAJE_TIPO_NO_PERMITIDO)
  if (problema === 'tamano') throw new ErrorDeDatos('archivo_grande', MENSAJE_ARCHIVO_GRANDE)

  const id = crypto.randomUUID()
  const { error } = await supabase.from('sesiones_simulador').insert({ id, ...aFila(datos) })
  if (error) throw aErrorDeDatos(error, { sin_permiso: MENSAJE_SIN_PERMISO })

  try {
    await subirAdjunto(
      BUCKET_SIMULADOR,
      { columna: 'sesion_simulador_id', id },
      certificado,
      MENSAJE_SIN_PERMISO_CERTIFICADO,
    )
  } catch (e) {
    const motivo = e instanceof Error ? e.message : 'No se pudo subir el certificado.'
    const { data: borradas } = await supabase
      .from('sesiones_simulador')
      .delete()
      .eq('id', id)
      .select('id')
    if (borradas && borradas.length > 0) {
      throw new ErrorDeDatos(
        'desconocido',
        `No se guardó la sesión porque no se pudo subir el certificado: ${motivo}`,
        e,
      )
    }
    throw new ErrorDeDatos(
      'desconocido',
      `La sesión quedó guardada sin certificado: ${motivo} Pide al director que lo adjunte.`,
      e,
    )
  }
}

/**
 * Guarda los cambios de una sesión (director y admin, por RLS) y, si se eligió, cambia el
 * certificado: sube el nuevo y quita los anteriores.
 */
export async function actualizarSesionSimulador(
  sesion: Pick<SesionSimulador, 'id' | 'certificados'>,
  datos: DatosSesionSimulador,
  certificado: File | null,
): Promise<{ archivosSinBorrar: number }> {
  const { data, error } = await supabase
    .from('sesiones_simulador')
    .update(aFila(datos))
    .eq('id', sesion.id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se guardó: la sesión no existe o no tienes permiso para editarla.')
  if (!certificado) return { archivosSinBorrar: 0 }
  await subirAdjunto(
    BUCKET_SIMULADOR,
    { columna: 'sesion_simulador_id', id: sesion.id },
    certificado,
    MENSAJE_SIN_PERMISO_CERTIFICADO,
  )
  let archivosSinBorrar = 0
  for (const anterior of sesion.certificados) {
    archivosSinBorrar += (await quitarAdjunto(BUCKET_SIMULADOR, anterior)).archivosSinBorrar
  }
  return { archivosSinBorrar }
}

/**
 * Elimina una sesión (director y admin, por RLS). Sus filas de adjuntos se borran en cascada y
 * después sus archivos de Storage; los que no se puedan borrar quedan huérfanos y se cuentan.
 */
export async function eliminarSesionSimulador(
  sesion: Pick<SesionSimulador, 'id' | 'certificados'>,
): Promise<{ archivosSinBorrar: number }> {
  const { data, error } = await supabase
    .from('sesiones_simulador')
    .delete()
    .eq('id', sesion.id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se eliminó: la sesión no existe o no tienes permiso para eliminarla.')
  return borrarArchivosDeStorage(
    BUCKET_SIMULADOR,
    sesion.certificados.map((c) => c.ruta),
  )
}

/** URL temporal para ver o descargar un certificado de simulador. */
export function urlDeCertificadoDeSimulador(ruta: string, nombreDescarga?: string) {
  return urlDeAdjunto(BUCKET_SIMULADOR, ruta, nombreDescarga)
}
