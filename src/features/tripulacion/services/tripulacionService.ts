/**
 * Datos de la tripulación en Supabase (ADR-0005): tripulantes, licencias, certificados y
 * sus adjuntos (tabla adjuntos + bucket privado tripulacion-certificados). La seguridad la
 * pone la base con RLS (ADR-0002): el director y el admin leen y editan todo; el piloto
 * solo lee su propia ficha. Cada función lanza ErrorDeDatos con el mensaje en español.
 */
import { supabase } from '@/lib/supabase'
import type { Tables, TablesInsert } from '@/lib/database.types'
import { aErrorDeDatos, ErrorDeDatos } from '@/lib/errores'
import { nombreDeArchivoSeguro } from '@/lib/archivos'
import {
  BUCKET_CERTIFICADOS,
  CAMPOS_POR_TIPO,
  MENSAJE_ARCHIVO_GRANDE,
  TAMANO_MAXIMO_ADJUNTO_BYTES,
  TIPOS_CERTIFICADO,
  type Adjunto,
  type CargoTripulante,
  type Certificado,
  type DatosCertificado,
  type DatosLicencia,
  type DatosTripulante,
  type Licencia,
  type ResultadoEliminacion,
  type TipoCertificado,
  type Tripulante,
  type UsuarioVinculado,
} from '../types'

/** Duración de las URL firmadas para ver o descargar un adjunto. */
const SEGUNDOS_URL_FIRMADA = 60

/** Tipos de archivo aceptados como soporte: PDF o imagen. */
export const ARCHIVOS_ACEPTADOS = 'application/pdf,image/*'

const CARGOS: readonly CargoTripulante[] = ['piloto', 'copiloto', 'operador', 'despachador']

type FilaTripulante = Pick<
  Tables<'tripulantes'>,
  'id' | 'nombre' | 'cargo' | 'documento_identidad' | 'fecha_vinculacion' | 'activo'
>
type FilaLicencia = Pick<Tables<'tripulante_licencias'>, 'id' | 'tripulante_id' | 'tipo' | 'numero'>
type FilaCertificado = Pick<
  Tables<'tripulante_certificados'>,
  | 'id'
  | 'tripulante_id'
  | 'tipo'
  | 'fecha'
  | 'vigencia_meses'
  | 'equipo'
  | 'posicion'
  | 'nombre_curso'
>
type FilaAdjunto = Pick<
  Tables<'adjuntos'>,
  'id' | 'certificado_id' | 'ruta' | 'nombre_archivo' | 'tipo_mime' | 'tamano_bytes'
>

export interface FilasTripulacion {
  tripulantes: readonly FilaTripulante[]
  licencias: readonly FilaLicencia[]
  certificados: readonly FilaCertificado[]
  adjuntos: readonly FilaAdjunto[]
}

function esCargo(valor: string): valor is CargoTripulante {
  return (CARGOS as readonly string[]).includes(valor)
}

function esTipoCertificado(valor: string): valor is TipoCertificado {
  return (TIPOS_CERTIFICADO as readonly string[]).includes(valor)
}

/** Fecha más reciente primero; las filas sin fecha al final. */
function porFechaDescendente(a: Certificado, b: Certificado): number {
  if (a.fecha === b.fecha) return 0
  if (!a.fecha) return 1
  if (!b.fecha) return -1
  return a.fecha < b.fecha ? 1 : -1
}

/**
 * Une las filas de las cuatro tablas en la ficha de cada tripulante. Los valores que la
 * base garantiza con CHECK (cargo y tipo) se validan: si llega uno desconocido se lanza
 * un error en vez de mostrar datos a medias.
 */
export function armarTripulantes(filas: FilasTripulacion): Tripulante[] {
  const adjuntosPorCertificado = new Map<string, Adjunto[]>()
  for (const a of filas.adjuntos) {
    if (!a.certificado_id) continue
    const lista = adjuntosPorCertificado.get(a.certificado_id) ?? []
    lista.push({
      id: a.id,
      certificadoId: a.certificado_id,
      ruta: a.ruta,
      nombreArchivo: a.nombre_archivo,
      tipoMime: a.tipo_mime,
      tamanoBytes: a.tamano_bytes,
    })
    adjuntosPorCertificado.set(a.certificado_id, lista)
  }

  const licenciasPorTripulante = new Map<string, Licencia[]>()
  for (const l of filas.licencias) {
    const lista = licenciasPorTripulante.get(l.tripulante_id) ?? []
    lista.push({ id: l.id, tripulanteId: l.tripulante_id, tipo: l.tipo, numero: l.numero })
    licenciasPorTripulante.set(l.tripulante_id, lista)
  }

  const certificadosPorTripulante = new Map<string, Certificado[]>()
  for (const c of filas.certificados) {
    if (!esTipoCertificado(c.tipo)) {
      throw new ErrorDeDatos(
        'desconocido',
        `La base devolvió un tipo de certificado desconocido: ${c.tipo}.`,
      )
    }
    const lista = certificadosPorTripulante.get(c.tripulante_id) ?? []
    lista.push({
      id: c.id,
      tripulanteId: c.tripulante_id,
      tipo: c.tipo,
      fecha: c.fecha,
      vigenciaMeses: c.vigencia_meses,
      equipo: c.equipo,
      posicion: c.posicion,
      nombreCurso: c.nombre_curso,
      adjuntos: adjuntosPorCertificado.get(c.id) ?? [],
    })
    certificadosPorTripulante.set(c.tripulante_id, lista)
  }

  return filas.tripulantes.map((t) => {
    if (!esCargo(t.cargo)) {
      throw new ErrorDeDatos('desconocido', `La base devolvió un cargo desconocido: ${t.cargo}.`)
    }
    return {
      id: t.id,
      nombre: t.nombre,
      cargo: t.cargo,
      documentoIdentidad: t.documento_identidad,
      fechaVinculacion: t.fecha_vinculacion,
      activo: t.activo,
      licencias: licenciasPorTripulante.get(t.id) ?? [],
      certificados: (certificadosPorTripulante.get(t.id) ?? []).sort(porFechaDescendente),
    }
  })
}

/**
 * Todos los tripulantes que el usuario puede ver, con licencias, certificados y adjuntos.
 * Cuatro consultas en paralelo; el director recibe todos y el piloto solo el suyo (RLS).
 */
export async function listarTripulantes(): Promise<Tripulante[]> {
  const [tripulantes, licencias, certificados, adjuntos] = await Promise.all([
    supabase
      .from('tripulantes')
      .select('id, nombre, cargo, documento_identidad, fecha_vinculacion, activo')
      .order('nombre'),
    supabase
      .from('tripulante_licencias')
      .select('id, tripulante_id, tipo, numero')
      .order('created_at'),
    supabase
      .from('tripulante_certificados')
      .select('id, tripulante_id, tipo, fecha, vigencia_meses, equipo, posicion, nombre_curso'),
    supabase
      .from('adjuntos')
      .select('id, certificado_id, ruta, nombre_archivo, tipo_mime, tamano_bytes')
      .eq('bucket', BUCKET_CERTIFICADOS)
      .order('created_at'),
  ])
  const error = tripulantes.error ?? licencias.error ?? certificados.error ?? adjuntos.error
  if (error) {
    throw aErrorDeDatos(error, { sin_permiso: 'No tienes permiso para ver la tripulación.' })
  }
  return armarTripulantes({
    tripulantes: tripulantes.data ?? [],
    licencias: licencias.data ?? [],
    certificados: certificados.data ?? [],
    adjuntos: adjuntos.data ?? [],
  })
}

/** Usuario de la aplicación vinculado al tripulante, o null si no tiene. */
export async function obtenerUsuarioVinculado(
  tripulanteId: string,
): Promise<UsuarioVinculado | null> {
  const { data, error } = await supabase
    .from('perfiles')
    .select('id, nombre, rol, activo')
    .eq('tripulante_id', tripulanteId)
    .maybeSingle()
  if (error) throw aErrorDeDatos(error)
  return data
}

/** Texto recortado o null si queda vacío. */
function textoONulo(valor: string | null | undefined): string | null {
  const limpio = (valor ?? '').trim()
  return limpio === '' ? null : limpio
}

function aFilaTripulante(datos: DatosTripulante) {
  return {
    nombre: datos.nombre.trim(),
    cargo: datos.cargo,
    documento_identidad: textoONulo(datos.documentoIdentidad),
    fecha_vinculacion: datos.fechaVinculacion || null,
    activo: datos.activo,
  } satisfies Omit<TablesInsert<'tripulantes'>, 'id'>
}

/** Comprueba que una edición o un borrado afectó la fila (RLS no da error: afecta 0 filas). */
function exigirFila(data: readonly unknown[] | null, mensaje: string): void {
  if (!data || data.length === 0) throw new ErrorDeDatos('no_encontrado', mensaje)
}

/** Crea el tripulante y devuelve su id. */
export async function crearTripulante(datos: DatosTripulante): Promise<string> {
  const { data, error } = await supabase
    .from('tripulantes')
    .insert(aFilaTripulante(datos))
    .select('id')
    .single()
  if (error)
    throw aErrorDeDatos(error, { sin_permiso: 'No tienes permiso para crear tripulantes.' })
  return data.id
}

export async function actualizarTripulante(id: string, datos: DatosTripulante): Promise<void> {
  const { data, error } = await supabase
    .from('tripulantes')
    .update(aFilaTripulante(datos))
    .eq('id', id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se guardó: el tripulante no existe o no tienes permiso para modificarlo.')
}

/** Rutas de Storage de los adjuntos de esos certificados. */
async function rutasDeAdjuntos(certificadoIds: readonly string[]): Promise<string[]> {
  if (certificadoIds.length === 0) return []
  const { data, error } = await supabase
    .from('adjuntos')
    .select('ruta')
    .eq('bucket', BUCKET_CERTIFICADOS)
    .in('certificado_id', [...certificadoIds])
  if (error) throw aErrorDeDatos(error)
  return (data ?? []).map((a) => a.ruta)
}

/**
 * Borra archivos de Storage después de borrar sus filas. Si falla, los archivos quedan
 * huérfanos (sin fila que los muestre) y se informa cuántos.
 */
async function borrarArchivos(rutas: readonly string[]): Promise<ResultadoEliminacion> {
  if (rutas.length === 0) return { archivosSinBorrar: 0 }
  try {
    const { data, error } = await supabase.storage.from(BUCKET_CERTIFICADOS).remove([...rutas])
    if (error) return { archivosSinBorrar: rutas.length }
    return { archivosSinBorrar: Math.max(0, rutas.length - (data?.length ?? 0)) }
  } catch {
    return { archivosSinBorrar: rutas.length }
  }
}

/**
 * Elimina el tripulante. La base borra en cascada sus licencias, certificados, adjuntos
 * (filas), programación y horas importadas; no lo deja borrar si tiene vuelos o un
 * usuario vinculado (on delete restrict). Después se borran sus archivos de Storage.
 */
export async function eliminarTripulante(id: string): Promise<ResultadoEliminacion> {
  const { data: certificados, error: errorCertificados } = await supabase
    .from('tripulante_certificados')
    .select('id')
    .eq('tripulante_id', id)
  if (errorCertificados) throw aErrorDeDatos(errorCertificados)
  const rutas = await rutasDeAdjuntos((certificados ?? []).map((c) => c.id))

  const { data, error } = await supabase.from('tripulantes').delete().eq('id', id).select('id')
  if (error) {
    throw aErrorDeDatos(error, {
      relacionado:
        'No se puede eliminar porque tiene vuelos registrados o un usuario vinculado. ' +
        'Puedes desactivarlo para que no aparezca como activo.',
      sin_permiso: 'No tienes permiso para eliminar tripulantes.',
    })
  }
  exigirFila(data, 'No se eliminó: el tripulante no existe o no tienes permiso para eliminarlo.')
  return borrarArchivos(rutas)
}

function aFilaLicencia(datos: DatosLicencia) {
  return { tipo: textoONulo(datos.tipo), numero: textoONulo(datos.numero) }
}

const MENSAJE_LICENCIA_VACIA = 'Escribe el tipo o el número de la licencia.'

export async function crearLicencia(tripulanteId: string, datos: DatosLicencia): Promise<void> {
  const { error } = await supabase
    .from('tripulante_licencias')
    .insert({ tripulante_id: tripulanteId, ...aFilaLicencia(datos) })
  if (error) throw aErrorDeDatos(error, { datos_invalidos: MENSAJE_LICENCIA_VACIA })
}

export async function actualizarLicencia(id: string, datos: DatosLicencia): Promise<void> {
  const { data, error } = await supabase
    .from('tripulante_licencias')
    .update(aFilaLicencia(datos))
    .eq('id', id)
    .select('id')
  if (error) throw aErrorDeDatos(error, { datos_invalidos: MENSAJE_LICENCIA_VACIA })
  exigirFila(data, 'No se guardó: la licencia no existe o no tienes permiso para modificarla.')
}

export async function eliminarLicencia(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('tripulante_licencias')
    .delete()
    .eq('id', id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se eliminó: la licencia no existe o no tienes permiso para eliminarla.')
}

/** Fila del certificado con solo los campos que admite su tipo (CHECK de la tabla). */
function aFilaCertificado(datos: DatosCertificado) {
  const campos = CAMPOS_POR_TIPO[datos.tipo]
  return {
    tipo: datos.tipo,
    fecha: datos.fecha || null,
    vigencia_meses: campos.vigencia ? datos.vigenciaMeses : null,
    equipo: campos.equipo ? textoONulo(datos.equipo) : null,
    posicion: campos.posicion ? textoONulo(datos.posicion) : null,
    nombre_curso: campos.nombreCurso ? textoONulo(datos.nombreCurso) : null,
  }
}

export async function crearCertificado(
  tripulanteId: string,
  datos: DatosCertificado,
): Promise<string> {
  const { data, error } = await supabase
    .from('tripulante_certificados')
    .insert({ tripulante_id: tripulanteId, ...aFilaCertificado(datos) })
    .select('id')
    .single()
  if (error) throw aErrorDeDatos(error)
  return data.id
}

export async function actualizarCertificado(id: string, datos: DatosCertificado): Promise<void> {
  const { data, error } = await supabase
    .from('tripulante_certificados')
    .update(aFilaCertificado(datos))
    .eq('id', id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se guardó: el certificado no existe o no tienes permiso para modificarlo.')
}

/** Elimina el certificado (sus adjuntos se borran en cascada) y luego sus archivos. */
export async function eliminarCertificado(id: string): Promise<ResultadoEliminacion> {
  const rutas = await rutasDeAdjuntos([id])
  const { data, error } = await supabase
    .from('tripulante_certificados')
    .delete()
    .eq('id', id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se eliminó: el certificado no existe o no tienes permiso para eliminarlo.')
  return borrarArchivos(rutas)
}

/** true si el archivo es PDF o imagen. */
export function esArchivoAceptado(archivo: Pick<File, 'type'>): boolean {
  return archivo.type === 'application/pdf' || archivo.type.startsWith('image/')
}

/**
 * Sube el soporte de un certificado: primero el archivo a Storage
 * (<certificado_id>/<uuid>-<nombre seguro>) y luego su fila en adjuntos. Si la fila
 * falla, se intenta borrar el archivo para no dejarlo huérfano. Rechaza antes de subir lo
 * que no sea PDF o imagen y lo que pase de 10 MB (el bucket tiene el mismo límite).
 */
export async function subirAdjunto(certificadoId: string, archivo: File): Promise<void> {
  if (!esArchivoAceptado(archivo)) {
    throw new ErrorDeDatos('datos_invalidos', 'Solo se aceptan archivos PDF o imágenes.')
  }
  if (archivo.size > TAMANO_MAXIMO_ADJUNTO_BYTES) {
    throw new ErrorDeDatos('archivo_grande', MENSAJE_ARCHIVO_GRANDE)
  }
  const ruta = `${certificadoId}/${crypto.randomUUID()}-${nombreDeArchivoSeguro(archivo.name)}`
  const almacen = supabase.storage.from(BUCKET_CERTIFICADOS)
  const { error: errorSubida } = await almacen.upload(ruta, archivo, { upsert: false })
  if (errorSubida) {
    throw aErrorDeDatos(errorSubida, {
      sin_permiso: 'No tienes permiso para adjuntar archivos.',
      archivo_grande: MENSAJE_ARCHIVO_GRANDE,
    })
  }
  const { error } = await supabase.from('adjuntos').insert({
    bucket: BUCKET_CERTIFICADOS,
    certificado_id: certificadoId,
    ruta,
    nombre_archivo: archivo.name,
    tipo_mime: archivo.type || null,
    tamano_bytes: archivo.size,
  })
  if (error) {
    await borrarArchivos([ruta])
    throw aErrorDeDatos(error, { sin_permiso: 'No tienes permiso para adjuntar archivos.' })
  }
}

/** Quita un adjunto: primero su fila y luego el archivo. */
export async function eliminarAdjunto(
  adjunto: Pick<Adjunto, 'id' | 'ruta'>,
): Promise<ResultadoEliminacion> {
  const { data, error } = await supabase.from('adjuntos').delete().eq('id', adjunto.id).select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se quitó: el archivo no existe o no tienes permiso para quitarlo.')
  return borrarArchivos([adjunto.ruta])
}

/**
 * URL temporal (60 s) para ver un adjunto o, con `nombreDescarga`, para descargarlo con
 * ese nombre. Storage solo la entrega si RLS deja leer el archivo.
 */
export async function urlDeAdjunto(ruta: string, nombreDescarga?: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET_CERTIFICADOS)
    .createSignedUrl(
      ruta,
      SEGUNDOS_URL_FIRMADA,
      nombreDescarga ? { download: nombreDescarga } : undefined,
    )
  if (error) throw aErrorDeDatos(error, { no_encontrado: 'El archivo ya no existe.' })
  return data.signedUrl
}
