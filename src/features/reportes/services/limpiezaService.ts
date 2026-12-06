/**
 * Limpieza de archivos huérfanos (Fase 8.1, ADR-0013; solo el admin, decisión de la Fase 4.1):
 * archivos de Storage que ninguna fila referencia (adjuntos, documentos, archivos de reportes
 * mensuales y respaldos). Nunca borra un archivo con fila: antes de borrar vuelve a leer las
 * filas y descarta lo que ya tenga una. Lanza ErrorDeDatos en español.
 */
import {
  archivosHuerfanos,
  BUCKETS_A_REVISAR,
  claveDeObjeto,
  type ObjetoDeStorage,
} from '@/domain/respaldos'
import { aErrorDeDatos } from '@/lib/errores'
import { supabase } from '@/lib/supabase'
import { borrarArchivosDeStorage } from '@/shared/services/adjuntos'
import type { ResultadoDeLimpieza } from '../types'
import { leerTodas } from './lecturas'

const TAMANO_LISTA = 1000

/** Lista un bucket completo (entra en las carpetas). */
async function listarBucket(bucket: string, carpeta = ''): Promise<ObjetoDeStorage[]> {
  const encontrados: ObjetoDeStorage[] = []
  for (let desde = 0; ; desde += TAMANO_LISTA) {
    const { data, error } = await supabase.storage
      .from(bucket)
      .list(carpeta, { limit: TAMANO_LISTA, offset: desde })
    if (error) throw aErrorDeDatos(error)
    for (const o of data) {
      const ruta = carpeta === '' ? o.name : `${carpeta}/${o.name}`
      if (o.id === null) {
        encontrados.push(...(await listarBucket(bucket, ruta)))
      } else {
        const tamano = (o.metadata as { size?: number } | null)?.size
        encontrados.push({
          bucket,
          ruta,
          tamanoBytes: typeof tamano === 'number' ? tamano : null,
          creado: o.created_at ?? null,
        })
      }
    }
    if (data.length < TAMANO_LISTA) return encontrados
  }
}

/** Claves (bucket + ruta) de todos los archivos que tienen fila. Si una lectura falla, lanza. */
async function rutasConFila(): Promise<Set<string>> {
  const ruta = (tabla: 'documentos' | 'reportes_mensuales_archivos' | 'respaldos') =>
    leerTodas<{ ruta: string }>((primera, ultima) =>
      supabase.from(tabla).select('ruta').order('id').range(primera, ultima),
    )
  const [adjuntos, documentos, archivosMensuales, respaldos] = await Promise.all([
    leerTodas<{ bucket: string; ruta: string }>((primera, ultima) =>
      supabase.from('adjuntos').select('bucket, ruta').order('id').range(primera, ultima),
    ),
    ruta('documentos'),
    ruta('reportes_mensuales_archivos'),
    ruta('respaldos'),
  ])
  const claves = new Set<string>()
  for (const a of adjuntos) claves.add(claveDeObjeto(a.bucket, a.ruta))
  for (const d of documentos) claves.add(claveDeObjeto('reportes', d.ruta))
  for (const m of archivosMensuales) claves.add(claveDeObjeto('reportes', m.ruta))
  for (const r of respaldos) claves.add(claveDeObjeto('respaldos', r.ruta))
  return claves
}

/**
 * Archivos de Storage sin fila. Primero lista los buckets y después lee las filas: un archivo
 * subido mientras tanto cuya fila se guarda enseguida no aparece como huérfano por error.
 */
export async function buscarHuerfanos(ahora: Date): Promise<ObjetoDeStorage[]> {
  const listas = await Promise.all(BUCKETS_A_REVISAR.map((b) => listarBucket(b)))
  const conFila = await rutasConFila()
  return archivosHuerfanos(listas.flat(), conFila, ahora)
}

/**
 * Borra los archivos elegidos. Vuelve a leer las filas y NO toca los que ya tengan una (se
 * cuentan en `sinBorrar`, igual que los que Storage no dejó borrar).
 */
export async function borrarHuerfanos(
  elegidos: readonly ObjetoDeStorage[],
): Promise<ResultadoDeLimpieza> {
  const conFila = await rutasConFila()
  const seguros = elegidos.filter((o) => !conFila.has(claveDeObjeto(o.bucket, o.ruta)))
  let sinBorrar = elegidos.length - seguros.length
  for (const bucket of new Set(seguros.map((o) => o.bucket))) {
    const rutas = seguros.filter((o) => o.bucket === bucket).map((o) => o.ruta)
    sinBorrar += (await borrarArchivosDeStorage(bucket, rutas)).archivosSinBorrar
  }
  return { borrados: elegidos.length - sinBorrar, sinBorrar }
}
