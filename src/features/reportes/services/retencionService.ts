/**
 * Retención de documentos (Fase 9.2d, ADR-0018; director de operaciones y admin): meses cuyos documentos cumplieron
 * 12 meses, la copia en ZIP, su eliminación de la app y «Mantener por ahora». Qué documentos
 * cumplieron el plazo y qué se elimina lo decide la base (documentos_archivables y
 * archivar_documentos); aquí solo se arma el ZIP y se borran los archivos de Storage.
 */
import {
  agruparPorBucket,
  alertaPospuesta,
  mesesVencidos,
  nombreDelPaquete,
  paquetePendiente,
  primerDiaDelMesSiguiente,
  rutaEnElPaquete,
  rutasSinRepetir,
  type OrigenArchivable,
} from '@/domain/retencion'
import { aErrorDeDatos, ErrorDeDatos } from '@/lib/errores'
import { supabase } from '@/lib/supabase'
import { borrarArchivosDeStorage } from '@/shared/services/adjuntos'
import type {
  CopiaDelMes,
  DatosDeDocumentos,
  DocumentoArchivable,
  MesParaArchivar,
  ResultadoDeArchivo,
} from '../types'
import { consultarDocumentos } from './documentosService'
import { leerTodas } from './lecturas'

const SIN_PERMISO = 'Solo el director de operaciones o el administrador pueden archivar documentos.'

/**
 * Las funciones de la base lanzan sus propios mensajes en español (por ejemplo «El paquete ya no
 * coincide, descárgalo de nuevo»): se muestran tal cual.
 */
function errorDeRetencion(error: unknown): ErrorDeDatos {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown }
  if (['P0001', 'P0002', '22023'].includes(String(code)) && typeof message === 'string') {
    return new ErrorDeDatos('desconocido', message, error)
  }
  return aErrorDeDatos(error, { sin_permiso: SIN_PERMISO })
}

interface FilaArchivable {
  adjunto_id: string
  bucket: string
  ruta: string
  nombre_archivo: string
  tamano_bytes: number | null
  vuelo_id: string | null
  servicio_id: string | null
  certificado_id: string | null
  fecha: string
}

function origenDe(fila: FilaArchivable): OrigenArchivable {
  if (fila.vuelo_id) return 'vuelo'
  if (fila.servicio_id) return 'mantenimiento'
  return 'certificado'
}

/** Matrícula (vuelos y mantenimiento) o nombre del tripulante (certificados) para la carpeta. */
function carpetaDe(
  fila: FilaArchivable,
  origen: OrigenArchivable,
  datos: DatosDeDocumentos,
): string {
  const documento = datos.documentos.find((d) => d.id === fila.adjunto_id)
  if (origen === 'certificado') {
    const tripulanteId = documento?.tripulanteIds[0]
    return datos.tripulantes.find((t) => t.id === tripulanteId)?.nombre ?? 'sin-tripulante'
  }
  return datos.aeronaves.find((a) => a.id === documento?.aeronaveId)?.matricula ?? 'sin-aeronave'
}

async function documentosArchivables(
  mes: string,
  datos: DatosDeDocumentos,
): Promise<DocumentoArchivable[]> {
  const { data, error } = await supabase.rpc('documentos_archivables', { p_mes: mes })
  if (error) throw errorDeRetencion(error)
  return ((data ?? []) as FilaArchivable[]).map((fila) => {
    const origen = origenDe(fila)
    return {
      adjuntoId: fila.adjunto_id,
      bucket: fila.bucket,
      ruta: fila.ruta,
      nombreArchivo: fila.nombre_archivo,
      tamanoBytes: fila.tamano_bytes ?? 0,
      origen,
      fecha: fila.fecha,
      carpeta: carpetaDe(fila, origen, datos),
    }
  })
}

/** Nombres de los perfiles (el director y el admin leen todos los perfiles: RLS). */
async function nombresDe(ids: readonly string[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids)]
  if (unicos.length === 0) return new Map()
  const { data, error } = await supabase.from('perfiles').select('id, nombre').in('id', unicos)
  if (error) throw errorDeRetencion(error)
  return new Map((data ?? []).flatMap((p) => (p.nombre ? [[p.id, p.nombre] as const] : [])))
}

/**
 * Meses con documentos que cumplieron el plazo y cuya alerta se muestra hoy (no pospuesta), del
 * más antiguo al más reciente, con el paquete sin aplicar del usuario si lo hay.
 */
export async function consultarRetencion(
  hoy: string,
  usuarioId: string,
): Promise<MesParaArchivar[]> {
  const datos = await consultarDocumentos()
  const vencidos = mesesVencidos(
    datos.documentos.map((d) => d.fecha),
    hoy,
  )
  if (vencidos.length === 0) return []

  const [pospuestas, paquetes] = await Promise.all([
    leerTodas((desde, hasta) =>
      supabase.from('retencion_pospuesta').select('mes, hasta').order('mes').range(desde, hasta),
    ),
    leerTodas((desde, hasta) =>
      supabase
        .from('paquetes_de_documentos')
        .select('id, mes, nombre_archivo, adjunto_ids, created_at, created_by, aplicado_en')
        .order('created_at')
        .range(desde, hasta),
    ),
  ])
  const registrados = paquetes.map((p) => ({
    id: p.id,
    mes: p.mes,
    nombreArchivo: p.nombre_archivo,
    creadoEn: p.created_at,
    creadoPor: p.created_by,
    aplicadoEn: p.aplicado_en,
    documentos: p.adjunto_ids.length,
  }))

  const visibles = vencidos.filter((mes) => !alertaPospuesta(mes, pospuestas, hoy))
  const nombres = await nombresDe(
    registrados.flatMap((p) => (p.creadoPor && p.creadoPor !== usuarioId ? [p.creadoPor] : [])),
  )
  const meses: MesParaArchivar[] = []
  for (const mes of visibles) {
    const documentos = await documentosArchivables(mes, datos)
    if (documentos.length === 0) continue
    const paquete = paquetePendiente(mes, registrados, usuarioId)
    meses.push({
      mes,
      documentos,
      bytes: documentos.reduce((total, d) => total + d.tamanoBytes, 0),
      paquete: paquete && {
        id: paquete.id,
        nombreArchivo: paquete.nombreArchivo,
        creadoEn: paquete.creadoEn,
        documentos: paquete.documentos,
        propio: paquete.creadoPor === usuarioId,
        descargadoPor: (paquete.creadoPor && nombres.get(paquete.creadoPor)) || null,
      },
    })
  }
  return meses
}

/**
 * «Descargar copia»: baja cada archivo de Storage, arma el ZIP (vuelos/fecha/aeronave,
 * mantenimiento/fecha/aeronave y certificados/fecha/tripulante) y lo registra en
 * paquetes_de_documentos. Si un archivo no se puede bajar, no se arma ni registra nada.
 */
export async function descargarCopia(mes: MesParaArchivar): Promise<CopiaDelMes> {
  const rutas = rutasSinRepetir(mes.documentos.map(rutaEnElPaquete))
  const entradas = []
  for (const [i, d] of mes.documentos.entries()) {
    const { data, error } = await supabase.storage.from(d.bucket).download(d.ruta)
    if (error || !data) {
      throw aErrorDeDatos(error, {
        no_encontrado: `No se encontró «${d.nombreArchivo}» en el servidor. No se armó la copia.`,
        sin_permiso: SIN_PERMISO,
      })
    }
    entradas.push({ ruta: rutas[i], datos: new Uint8Array(await data.arrayBuffer()) })
  }
  // JSZip se carga bajo demanda: no suma peso a la carga inicial de la app.
  const { armarZip } = await import('@/lib/zip')
  const datos = await armarZip(entradas)
  const nombreArchivo = nombreDelPaquete(mes.mes)
  const { error } = await supabase.from('paquetes_de_documentos').insert({
    mes: mes.mes,
    nombre_archivo: nombreArchivo,
    adjunto_ids: mes.documentos.map((d) => d.adjuntoId),
    bytes: datos.byteLength,
  })
  if (error) throw errorDeRetencion(error)
  return { nombreArchivo, datos }
}

/**
 * «Eliminar de la app»: la base comprueba que el paquete coincide con lo que hoy se puede
 * archivar, deja las constancias y borra las filas de adjuntos; después se borran los archivos
 * de Storage. Los que no se puedan borrar quedan huérfanos y los recoge Limpieza.
 */
export async function archivarMes(paqueteId: string): Promise<ResultadoDeArchivo> {
  const { data, error } = await supabase.rpc('archivar_documentos', { p_paquete: paqueteId })
  if (error) throw errorDeRetencion(error)
  const archivos = data ?? []
  let archivosSinBorrar = 0
  for (const [bucket, rutas] of agruparPorBucket(archivos)) {
    archivosSinBorrar += (await borrarArchivosDeStorage(bucket, rutas)).archivosSinBorrar
  }
  return { eliminados: archivos.length, archivosSinBorrar }
}

/** «Mantener por ahora»: oculta la alerta del mes hasta el día 1 del mes siguiente a hoy. */
export async function mantenerPorAhora(mes: string, hoy: string): Promise<void> {
  const { error } = await supabase
    .from('retencion_pospuesta')
    .upsert({ mes, hasta: primerDiaDelMesSiguiente(hoy) }, { onConflict: 'mes' })
  if (error) throw errorDeRetencion(error)
}
