/**
 * Traducción de errores de Supabase (PostgREST y Storage) a mensajes en español para el
 * usuario (ADR-0005). Los services lanzan ErrorDeDatos; los componentes muestran
 * error.message sin conocer los detalles de Supabase.
 *
 * Formas verificadas en @supabase/supabase-js 2.119.2:
 * - PostgREST: { message, details, hint, code }. Sin conexión: code '' y message
 *   "TypeError: Failed to fetch" (postgrest-js, catch de fetch).
 * - Storage: StorageError / StorageApiError con status (estado HTTP, número) y statusCode
 *   (texto: el statusCode del cuerpo de la respuesta o, si falta, su code o el estado HTTP).
 *
 * El servidor de Storage (supabase/storage, StorageBackendError) pone el código real en el
 * cuerpo (statusCode "413", "415"…) y puede responder con HTTP 400 para esos errores. Por eso
 * se mira primero statusCode y después status.
 */

/** Motivos que la interfaz distingue. */
export type MotivoError =
  | 'sin_conexion'
  | 'sin_permiso'
  | 'relacionado'
  | 'duplicado'
  | 'datos_invalidos'
  | 'no_encontrado'
  | 'archivo_grande'
  | 'tipo_no_permitido'
  | 'desconocido'

export const MENSAJE_POR_MOTIVO: Record<MotivoError, string> = {
  sin_conexion: 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.',
  sin_permiso: 'No tienes permiso para hacer esta acción.',
  relacionado: 'No se puede completar porque hay otros registros relacionados.',
  duplicado: 'Ya existe un registro con esos datos.',
  datos_invalidos: 'Los datos no son válidos. Revisa los campos e inténtalo de nuevo.',
  no_encontrado: 'El registro no existe o ya fue eliminado.',
  archivo_grande: 'El archivo es demasiado grande.',
  tipo_no_permitido: 'Ese tipo de archivo no está permitido.',
  desconocido: 'Ocurrió un error inesperado. Inténtalo de nuevo.',
}

/** Códigos de PostgreSQL y PostgREST que se reconocen. */
const MOTIVO_POR_CODIGO: Record<string, MotivoError> = {
  '42501': 'sin_permiso', // insufficient_privilege (incluye RLS al insertar)
  '23503': 'relacionado', // foreign_key_violation
  '23505': 'duplicado', // unique_violation
  '23514': 'datos_invalidos', // check_violation
  '23502': 'datos_invalidos', // not_null_violation
  '22P02': 'datos_invalidos', // invalid_text_representation
  '22003': 'datos_invalidos', // numeric_value_out_of_range (por ejemplo, vigencia_meses smallint)
  '22007': 'datos_invalidos', // invalid_datetime_format
  '22008': 'datos_invalidos', // datetime_field_overflow
  PGRST116: 'no_encontrado', // .single() sin filas (o RLS que la oculta)
}

/** Estados HTTP de Storage que se reconocen. */
const MOTIVO_POR_ESTADO_HTTP: Record<number, MotivoError> = {
  400: 'datos_invalidos',
  401: 'sin_permiso',
  403: 'sin_permiso',
  404: 'no_encontrado',
  409: 'duplicado',
  413: 'archivo_grande', // EntityTooLarge: supera el file_size_limit del bucket
  415: 'tipo_no_permitido', // InvalidMimeType: no está en allowed_mime_types del bucket
}

/** Error con mensaje en español listo para mostrar. Conserva el error original en cause. */
export class ErrorDeDatos extends Error {
  readonly motivo: MotivoError

  constructor(motivo: MotivoError, mensaje: string, causa?: unknown) {
    super(mensaje, { cause: causa })
    this.name = 'ErrorDeDatos'
    this.motivo = motivo
  }
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null
}

/** Motivo de un error de Supabase, de fetch o desconocido. */
export function motivoDeError(error: unknown): MotivoError {
  if (error instanceof ErrorDeDatos) return error.motivo
  if (!esObjeto(error)) return 'desconocido'

  // Storage: StorageError / StorageApiError (statusCode en texto del cuerpo; status HTTP).
  if ('statusCode' in error || error.name === 'StorageApiError' || error.name === 'StorageError') {
    const delCuerpo = Number(error.statusCode ?? Number.NaN)
    if (MOTIVO_POR_ESTADO_HTTP[delCuerpo]) return MOTIVO_POR_ESTADO_HTTP[delCuerpo]
    const estado = typeof error.status === 'number' ? error.status : delCuerpo
    if (MOTIVO_POR_ESTADO_HTTP[estado]) return MOTIVO_POR_ESTADO_HTTP[estado]
    if (estado === 0 || error.name === 'StorageUnknownError') return 'sin_conexion'
    return 'desconocido'
  }

  // PostgREST: { code, message, details, hint }.
  if (typeof error.code === 'string') {
    if (error.code === '') return 'sin_conexion'
    return MOTIVO_POR_CODIGO[error.code] ?? 'desconocido'
  }

  // fetch rechazado fuera de supabase-js (por ejemplo TypeError: Failed to fetch).
  if (error instanceof TypeError && /fetch/i.test(error.message)) return 'sin_conexion'
  return 'desconocido'
}

/**
 * Convierte cualquier error en ErrorDeDatos con su mensaje en español. `mensajes`
 * permite un texto más preciso para un motivo en una operación concreta (por ejemplo,
 * 'relacionado' al eliminar un tripulante con vuelos).
 */
export function aErrorDeDatos(
  error: unknown,
  mensajes: Partial<Record<MotivoError, string>> = {},
): ErrorDeDatos {
  if (error instanceof ErrorDeDatos && !mensajes[error.motivo]) return error
  const motivo = motivoDeError(error)
  return new ErrorDeDatos(motivo, mensajes[motivo] ?? MENSAJE_POR_MOTIVO[motivo], error)
}

/**
 * Comprueba que una edición o un borrado afectó al menos una fila. RLS no da error al
 * editar o borrar sin permiso: afecta 0 filas (ADR-0005). Se usa con `.select('id')`.
 */
export function exigirFila(data: readonly unknown[] | null, mensaje: string): void {
  if (!data || data.length === 0) throw new ErrorDeDatos('no_encontrado', mensaje)
}
