/**
 * Nombre y firma del Director de operaciones (Fase 9.3c, ADR-0022). La imagen va en el bucket
 * PRIVADO «firmas», en la carpeta de quien la sube (director/<id del usuario>/<uuid>.png), y su
 * ruta en compania.firma_ruta; quién la subió y cuándo los pone la base. La base exige (RLS y
 * disparador) que solo el director de operaciones que la subió la lea, la use o la cambie, y solo
 * con la contraseña confirmada hace 5 minutos o menos: antes de llamar a subir, eliminar o
 * descargar, la app la vuelve a pedir (DialogoContrasena del módulo sesion). El admin no puede.
 */
import { supabase } from '@/lib/supabase'
import { aErrorDeDatos, ErrorDeDatos, exigirFila } from '@/lib/errores'
import { ErrorDeImagen, prepararFirma, tamanoDePng, type FirmaProcesada } from '@/lib/imagenes'
import { errorDelNombreDelDirector } from '@/domain/firmaDirector'
import { borrarArchivosDeStorage } from '@/shared/services/adjuntos'

export const BUCKET_FIRMAS = 'firmas'

const SOLO_DIRECTOR = 'Solo el Director de operaciones puede cambiar su nombre y su firma.'
const CONFIRMA_CONTRASENA =
  'La base no aceptó el cambio: vuelve a confirmar tu contraseña e inténtalo de nuevo. Si la ' +
  'firma cargada es de otro usuario, solo esa persona la puede cambiar.'

/** Firma lista para poner en un documento: PNG procesado y su tamaño en píxeles. */
export interface FirmaDescargada {
  png: Uint8Array
  ancho: number
  alto: number
}

/**
 * Prepara la imagen elegida para la vista previa (fondo transparente, sin márgenes, PNG). Los
 * problemas de la imagen llegan como ErrorDeDatos en español.
 */
export async function prepararImagenDeFirma(archivo: Blob): Promise<FirmaProcesada> {
  try {
    return await prepararFirma(archivo)
  } catch (error) {
    if (error instanceof ErrorDeImagen) throw new ErrorDeDatos('datos_invalidos', error.message)
    throw aErrorDeDatos(error)
  }
}

/** Guarda el nombre del director (columna compania.director_operaciones). */
export async function guardarNombreDelDirector(companiaId: string, nombre: string): Promise<void> {
  const problema = errorDelNombreDelDirector(nombre)
  if (problema) throw new ErrorDeDatos('datos_invalidos', problema)
  const { data, error } = await supabase
    .from('compania')
    .update({ director_operaciones: nombre.trim() })
    .eq('id', companiaId)
    .select('id')
  if (error) throw aErrorDeDatos(error, { sin_permiso: SOLO_DIRECTOR })
  exigirFila(data, `No se guardó. ${SOLO_DIRECTOR}`)
}

/**
 * Sube la firma ya procesada y la deja como la firma vigente; la anterior (si había) se borra.
 * Si no se puede guardar la ruta, se borra la imagen recién subida.
 */
export async function subirFirma(
  companiaId: string,
  anterior: string | null,
  png: Blob,
): Promise<void> {
  const { data: sesion } = await supabase.auth.getSession()
  const usuario = sesion.session?.user.id
  if (!usuario) {
    throw new ErrorDeDatos('sin_permiso', 'Tu sesión se cerró. Vuelve a iniciar sesión.')
  }
  const ruta = `director/${usuario}/${crypto.randomUUID()}.png`
  const { error: errorSubida } = await supabase.storage
    .from(BUCKET_FIRMAS)
    .upload(ruta, png, { contentType: 'image/png', upsert: false })
  if (errorSubida) throw aErrorDeDatos(errorSubida, { sin_permiso: CONFIRMA_CONTRASENA })
  const { data, error } = await supabase
    .from('compania')
    .update({ firma_ruta: ruta })
    .eq('id', companiaId)
    .select('id')
  if (error || !data?.length) {
    await borrarArchivosDeStorage(BUCKET_FIRMAS, [ruta])
    if (error) throw aErrorDeDatos(error, { sin_permiso: CONFIRMA_CONTRASENA })
    exigirFila(data, `No se guardó. ${SOLO_DIRECTOR}`)
  }
  if (anterior && anterior !== ruta) await borrarArchivosDeStorage(BUCKET_FIRMAS, [anterior])
}

/** Quita la firma: primero de la configuración y después la imagen del bucket. */
export async function eliminarFirma(companiaId: string, ruta: string): Promise<void> {
  const { data, error } = await supabase
    .from('compania')
    .update({ firma_ruta: null })
    .eq('id', companiaId)
    .select('id')
  if (error) throw aErrorDeDatos(error, { sin_permiso: CONFIRMA_CONTRASENA })
  exigirFila(data, `No se eliminó. ${SOLO_DIRECTOR}`)
  await borrarArchivosDeStorage(BUCKET_FIRMAS, [ruta])
}

/** Ruta de la firma vigente (o null). Todos los roles leen compania; la imagen, solo el director. */
export async function rutaDeLaFirma(): Promise<string | null> {
  const { data, error } = await supabase.from('compania').select('firma_ruta').maybeSingle()
  if (error) throw aErrorDeDatos(error)
  return data?.firma_ruta ?? null
}

/**
 * Descarga la imagen de la firma para ponerla en un documento. Exige la contraseña confirmada
 * hace poco (la base no la entrega sin ella).
 */
export async function descargarFirma(): Promise<FirmaDescargada> {
  const ruta = await rutaDeLaFirma()
  if (!ruta) {
    throw new ErrorDeDatos('no_encontrado', 'No hay firma cargada: súbela en Configuración.')
  }
  const { data, error } = await supabase.storage.from(BUCKET_FIRMAS).download(ruta)
  if (error || !data) {
    throw aErrorDeDatos(error, {
      sin_permiso: 'No se pudo leer tu firma: vuelve a confirmar tu contraseña.',
      no_encontrado: 'No se pudo leer tu firma: vuelve a confirmar tu contraseña.',
    })
  }
  const png = new Uint8Array(await data.arrayBuffer())
  const tamano = tamanoDePng(png)
  if (!tamano)
    throw new ErrorDeDatos('datos_invalidos', 'La imagen de la firma no es un PNG válido.')
  return { png, ...tamano }
}
