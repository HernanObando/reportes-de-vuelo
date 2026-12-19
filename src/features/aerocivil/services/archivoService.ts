/**
 * Archivo de reportes (Fase 7.3, ADR-0012): cada PDF que se genera queda en el bucket privado
 * «reportes» y en sus tablas, como en el diseño de la base (ADR-0002):
 * - PDF del mes (control, horas, programación cumplida y carta de estadística):
 *   `mensuales/<AAAA-MM>/<archivo>`, una fila por tipo en reportes_mensuales_archivos y la foto
 *   de la estadística del mes en reportes_mensuales. Regenerar REEMPLAZA el archivo del tipo
 *   (la tabla admite uno por mes y tipo, como el prototipo) y actualiza la foto.
 * - Certificaciones de horas: `documentos/<id>/<archivo>` y una fila nueva en documentos cada
 *   vez (cada certificación es un documento expedido en una fecha; no se reemplaza).
 *   La que pide el propio tripulante va en `documentos/solicitadas/<tripulante>/<id>/<archivo>` y
 *   guarda tripulante_solicitante_id (quién y cuándo quedan en created_by y created_at).
 * El director y el admin leen y escriben todo; el piloto solo crea y lee las certificaciones que él
 * mismo pidió (RLS de las tablas y del bucket).
 */
import type { EstadisticaDelMes } from '@/domain/cartas'
import { aErrorDeDatos, ErrorDeDatos } from '@/lib/errores'
import { supabase } from '@/lib/supabase'
import { borrarArchivosDeStorage, urlDeAdjunto } from '@/shared/services/adjuntos'
import { TIPO_PDF } from '@/shared/utils/descargas'
import {
  BUCKET_REPORTES,
  CATEGORIA_CERTIFICACION,
  type ArchivoGenerado,
  type CertificacionArchivada,
  type MesArchivado,
  type TipoArchivoMensual,
} from '../types'

const SIN_PERMISO = 'Solo el director y el admin pueden archivar reportes.'
const SIN_PERMISO_PROPIA = 'No tienes permiso para archivar esta certificación.'

const comoBlob = (datos: Uint8Array) => {
  const copia = new Uint8Array(datos.byteLength)
  copia.set(datos)
  return new Blob([copia], { type: TIPO_PDF })
}

async function subir(
  ruta: string,
  datos: Uint8Array,
  reemplazar: boolean,
  sinPermiso = SIN_PERMISO,
): Promise<void> {
  const { error } = await supabase.storage
    .from(BUCKET_REPORTES)
    .upload(ruta, comoBlob(datos), { upsert: reemplazar, contentType: TIPO_PDF })
  if (error) throw aErrorDeDatos(error, { sin_permiso: sinPermiso })
}

/**
 * Archiva un PDF del mes "AAAA-MM": sube el archivo (reemplaza el anterior del mismo nombre),
 * guarda la foto de la estadística del mes y deja una fila por tipo. Si el tipo tenía otro
 * archivo con otro nombre, lo borra del bucket.
 */
export async function archivarPdfDelMes(
  tipo: TipoArchivoMensual,
  anioMes: string,
  archivo: Pick<ArchivoGenerado, 'nombre' | 'datos'>,
  estadistica: EstadisticaDelMes,
  ahora: Date,
): Promise<void> {
  const ruta = `mensuales/${anioMes}/${archivo.nombre}`
  await subir(ruta, archivo.datos, true)
  const generadoEn = ahora.toISOString()
  const { data: reporte, error } = await supabase
    .from('reportes_mensuales')
    .upsert(
      {
        periodo: `${anioMes}-01`,
        estadisticas: JSON.parse(JSON.stringify(estadistica)),
        estadisticas_generadas_en: generadoEn,
      },
      { onConflict: 'periodo' },
    )
    .select('id')
    .single()
  if (error) throw aErrorDeDatos(error, { sin_permiso: SIN_PERMISO })

  const { data: anterior, error: errorAnterior } = await supabase
    .from('reportes_mensuales_archivos')
    .select('ruta')
    .eq('reporte_id', reporte.id)
    .eq('tipo', tipo)
    .maybeSingle()
  if (errorAnterior) throw aErrorDeDatos(errorAnterior)
  const { error: errorArchivo } = await supabase.from('reportes_mensuales_archivos').upsert(
    {
      reporte_id: reporte.id,
      tipo,
      nombre_archivo: archivo.nombre,
      ruta,
      generado_en: generadoEn,
    },
    { onConflict: 'reporte_id,tipo' },
  )
  if (errorArchivo) throw aErrorDeDatos(errorArchivo, { sin_permiso: SIN_PERMISO })
  if (anterior && anterior.ruta !== ruta)
    await borrarArchivosDeStorage(BUCKET_REPORTES, [anterior.ruta])
}

/**
 * Archiva una certificación: primero el archivo en `documentos/<id>/` y luego su fila en
 * documentos. Si la fila falla, intenta borrar el archivo. Con `solicitanteId` es la que pide el
 * propio tripulante: como él no puede borrar, un archivo sin fila lo quita Limpieza. También la
 * usa el director al aprobar una solicitud de certificado firmado (Fase 9.3c): queda como
 * certificado del piloto. Devuelve el id del documento.
 */
export async function archivarCertificacion(
  archivo: Pick<ArchivoGenerado, 'nombre' | 'datos'>,
  hoy: string,
  solicitanteId?: string,
  sinPermisoPropio = SIN_PERMISO_PROPIA,
): Promise<string> {
  const id = crypto.randomUUID()
  const carpeta = solicitanteId ? `documentos/solicitadas/${solicitanteId}` : 'documentos'
  const ruta = `${carpeta}/${id}/${archivo.nombre}`
  const sinPermiso = solicitanteId ? sinPermisoPropio : SIN_PERMISO
  await subir(ruta, archivo.datos, false, sinPermiso)
  const { error } = await supabase.from('documentos').insert({
    id,
    nombre: archivo.nombre,
    categoria: CATEGORIA_CERTIFICACION,
    fecha: hoy,
    ruta,
    tripulante_solicitante_id: solicitanteId ?? null,
  })
  if (error) {
    await borrarArchivosDeStorage(BUCKET_REPORTES, [ruta])
    throw aErrorDeDatos(error, { sin_permiso: sinPermiso })
  }
  return id
}

/** Meses archivados, del más reciente al más antiguo, con sus PDF. */
export async function consultarArchivoMensual(): Promise<MesArchivado[]> {
  const [reportes, archivos] = await Promise.all([
    supabase
      .from('reportes_mensuales')
      .select('id, periodo, estadisticas_generadas_en')
      .order('periodo', { ascending: false }),
    supabase
      .from('reportes_mensuales_archivos')
      .select('reporte_id, tipo, nombre_archivo, ruta, generado_en')
      .order('tipo'),
  ])
  if (reportes.error) throw aErrorDeDatos(reportes.error)
  if (archivos.error) throw aErrorDeDatos(archivos.error)
  return (reportes.data ?? []).map((r) => ({
    anioMes: r.periodo.slice(0, 7),
    estadisticasGeneradasEn: r.estadisticas_generadas_en,
    archivos: (archivos.data ?? [])
      .filter((a) => a.reporte_id === r.id)
      .map((a) => ({
        tipo: a.tipo as TipoArchivoMensual,
        nombre: a.nombre_archivo,
        ruta: a.ruta,
        generadoEn: a.generado_en,
      })),
  }))
}

/**
 * Certificaciones archivadas, de la más reciente a la más antigua. Con `solicitanteId`, solo las
 * que pidió ese tripulante desde «Mis Datos».
 */
export async function consultarCertificaciones(
  solicitanteId?: string,
): Promise<CertificacionArchivada[]> {
  let consulta = supabase
    .from('documentos')
    .select('id, nombre, fecha, ruta, created_at, tripulante_solicitante_id')
    .eq('categoria', CATEGORIA_CERTIFICACION)
  if (solicitanteId) consulta = consulta.eq('tripulante_solicitante_id', solicitanteId)
  const { data, error } = await consulta
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw aErrorDeDatos(error)
  const filas = data ?? []
  // Las firmadas por el Director al aprobar una solicitud (Fase 9.3c) también llevan el
  // tripulante solicitante: se distinguen por la solicitud aprobada que las apunta.
  const firmadas = new Set<string>()
  if (filas.some((d) => d.tripulante_solicitante_id)) {
    const aprobadas = await supabase
      .from('solicitudes_certificado')
      .select('documento_id')
      .eq('estado', 'aprobada')
    if (aprobadas.error) throw aErrorDeDatos(aprobadas.error)
    for (const s of aprobadas.data ?? []) if (s.documento_id) firmadas.add(s.documento_id)
  }
  return filas.map((d) => ({
    id: d.id,
    nombre: d.nombre,
    fecha: d.fecha,
    ruta: d.ruta,
    solicitadaPorTripulante: Boolean(d.tripulante_solicitante_id) && !firmadas.has(d.id),
    firmadaPorElDirector: firmadas.has(d.id),
  }))
}

/** URL temporal (60 s) para ver un archivo del archivo o, con su nombre, para descargarlo. */
export async function urlDeArchivo(ruta: string, nombreDescarga?: string): Promise<string> {
  if (!ruta) throw new ErrorDeDatos('no_encontrado', 'El archivo ya no existe.')
  return urlDeAdjunto(BUCKET_REPORTES, ruta, nombreDescarga)
}
