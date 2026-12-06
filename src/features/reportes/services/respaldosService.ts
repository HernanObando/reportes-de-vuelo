/**
 * Respaldos (Fase 8.1, ADR-0013; solo el admin, decisión P14): lee todas las tablas, arma un
 * JSON con la fecha, lo entrega para descargar y lo guarda en el bucket `respaldos` con su fila
 * en la tabla `respaldos`. Lista, descarga y borra los respaldos guardados. NO restaura (queda a
 * decisión de Duvan: ver ADR-0013). La seguridad la pone la base: tabla y bucket son solo del
 * admin. Lanza ErrorDeDatos en español.
 */
import {
  contenidoDelRespaldo,
  nombreDeArchivoDeRespaldo,
  rutaDeRespaldo,
  TABLAS_DEL_RESPALDO,
  totalDeFilas,
  type TablaDelRespaldo,
} from '@/domain/respaldos'
import { aErrorDeDatos, exigirFila } from '@/lib/errores'
import { supabase } from '@/lib/supabase'
import { borrarArchivosDeStorage, urlDeAdjunto } from '@/shared/services/adjuntos'
import type { Respaldo, ResultadoDeRespaldo } from '../types'
import { leerTodas } from './lecturas'

export const BUCKET_RESPALDOS = 'respaldos'

const TIPO_JSON = 'application/json'

/** Todas las filas de una tabla, con un orden estable para paginar. */
const leerTabla = (tabla: TablaDelRespaldo): Promise<unknown[]> =>
  leerTodas<unknown>((primera, ultima) =>
    supabase.from(tabla).select('*').order('id').range(primera, ultima),
  )

interface FilaRespaldo {
  id: string
  fecha: string
  nota: string | null
  ruta: string
  tamano_bytes: number | null
}

const aRespaldo = (f: FilaRespaldo): Respaldo => ({
  id: f.id,
  fecha: f.fecha,
  nota: f.nota,
  ruta: f.ruta,
  tamanoBytes: f.tamano_bytes,
})

/**
 * Crea el respaldo completo. Siempre devuelve el archivo para descargar; si no se puede guardar
 * en el servidor (bucket o tabla), lo dice en `errorAlGuardar` y no pierde el respaldo.
 */
export async function crearRespaldo(
  nota: string | null,
  ahora: Date,
): Promise<ResultadoDeRespaldo> {
  const filas = await Promise.all(TABLAS_DEL_RESPALDO.map(leerTabla))
  const tablas = Object.fromEntries(TABLAS_DEL_RESPALDO.map((t, i) => [t, filas[i]])) as Record<
    TablaDelRespaldo,
    unknown[]
  >
  const contenido = contenidoDelRespaldo(ahora, tablas)
  const datos = new TextEncoder().encode(JSON.stringify(contenido))
  const resultado: ResultadoDeRespaldo = {
    nombre: nombreDeArchivoDeRespaldo(ahora),
    datos,
    totalFilas: totalDeFilas(contenido.conteos),
    errorAlGuardar: null,
    respaldo: null,
  }

  const id = crypto.randomUUID()
  const ruta = rutaDeRespaldo(id)
  const { error: errorSubida } = await supabase.storage
    .from(BUCKET_RESPALDOS)
    .upload(ruta, new Blob([datos.slice()], { type: TIPO_JSON }), { contentType: TIPO_JSON })
  if (errorSubida) {
    resultado.errorAlGuardar = aErrorDeDatos(errorSubida).message
    return resultado
  }
  const { data, error } = await supabase
    .from('respaldos')
    .insert({
      id,
      fecha: ahora.toISOString(),
      nota: nota?.trim() || null,
      ruta,
      tamano_bytes: datos.byteLength,
    })
    .select('id, fecha, nota, ruta, tamano_bytes')
    .single()
  if (error) {
    await borrarArchivosDeStorage(BUCKET_RESPALDOS, [ruta])
    resultado.errorAlGuardar = aErrorDeDatos(error).message
    return resultado
  }
  resultado.respaldo = aRespaldo(data)
  return resultado
}

/** Respaldos guardados, del más reciente al más antiguo. */
export async function listarRespaldos(): Promise<Respaldo[]> {
  const { data, error } = await supabase
    .from('respaldos')
    .select('id, fecha, nota, ruta, tamano_bytes')
    .order('fecha', { ascending: false })
  if (error) throw aErrorDeDatos(error)
  return data.map(aRespaldo)
}

/** URL firmada (60 s) que descarga el respaldo con su nombre. */
export function urlDeRespaldo(respaldo: Pick<Respaldo, 'ruta' | 'fecha'>): Promise<string> {
  return urlDeAdjunto(
    BUCKET_RESPALDOS,
    respaldo.ruta,
    nombreDeArchivoDeRespaldo(new Date(respaldo.fecha)),
  )
}

/**
 * Borra un respaldo: primero la fila (así ninguna fila apunta a un archivo que ya no existe) y
 * luego el archivo. Devuelve si el archivo quedó sin borrar (la limpieza de huérfanos lo quita).
 */
export async function borrarRespaldo(
  respaldo: Pick<Respaldo, 'id' | 'ruta'>,
): Promise<{ archivoSinBorrar: boolean }> {
  const { data, error } = await supabase
    .from('respaldos')
    .delete()
    .eq('id', respaldo.id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No tienes permiso para borrar respaldos o el respaldo ya no existe.')
  const { archivosSinBorrar } = await borrarArchivosDeStorage(BUCKET_RESPALDOS, [respaldo.ruta])
  return { archivoSinBorrar: archivosSinBorrar > 0 }
}
