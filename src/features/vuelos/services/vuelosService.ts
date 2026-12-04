/**
 * Datos del registro de vuelo en Supabase (ADR-0005, ADR-0006): vuelos, sus adjuntos (tabla
 * adjuntos + bucket privado vuelos-adjuntos), el directorio de la tripulación y las dos
 * funciones seguras de los avisos. La seguridad la pone la base con RLS (ADR-0002): el director
 * y el admin registran cualquier vuelo; el piloto solo vuelos en los que participa. Cada función
 * lanza ErrorDeDatos con el mensaje en español.
 */
import { supabase } from '@/lib/supabase'
import type { TablesInsert } from '@/lib/database.types'
import { aErrorDeDatos, ErrorDeDatos, type MotivoError } from '@/lib/errores'
import { nombreDeArchivoSeguro } from '@/lib/archivos'
import type { DiaProgramado, HorasPrevias } from '@/domain/avisosVuelo'
import {
  MENSAJE_ARCHIVO_GRANDE,
  MENSAJE_TIPO_NO_PERMITIDO,
  problemaDeArchivo,
} from '@/shared/utils/archivos'
import {
  BUCKET_VUELOS,
  type CargoTripulacion,
  type DatosVuelo,
  type ResultadoAdjuntos,
  type TripulanteDelDirectorio,
} from '../types'

const CARGOS: readonly CargoTripulacion[] = ['piloto', 'copiloto', 'operador', 'despachador']

function esCargo(valor: string): valor is CargoTripulacion {
  return (CARGOS as readonly string[]).includes(valor)
}

/**
 * Tripulación para elegir en el formulario, por nombre. Se lee de la vista
 * tripulantes_directorio (id, nombre, cargo, activo), que ven todos los roles: el piloto no
 * puede leer la tabla tripulantes completa (RLS).
 */
export async function listarDirectorioTripulacion(): Promise<TripulanteDelDirectorio[]> {
  const { data, error } = await supabase
    .from('tripulantes_directorio')
    .select('id, nombre, cargo, activo')
    .order('nombre')
  if (error) throw aErrorDeDatos(error)
  const lista: TripulanteDelDirectorio[] = []
  for (const t of data ?? []) {
    if (t.id && t.nombre && t.cargo && esCargo(t.cargo)) {
      lista.push({ id: t.id, nombre: t.nombre, cargo: t.cargo, activo: t.activo ?? false })
    }
  }
  return lista
}

function textoONulo(valor: string | null | undefined): string | null {
  const limpio = (valor ?? '').trim()
  return limpio === '' ? null : limpio
}

/** Fila de vuelos con los nombres de columna de la base. */
function aFilaVuelo(d: DatosVuelo) {
  const c = d.combustible
  return {
    fecha: d.fecha,
    aeronave_id: d.aeronaveId,
    piloto_id: d.pilotoId,
    copiloto_id: d.copilotoId,
    operador: textoONulo(d.operador),
    origen: d.origen.trim().toUpperCase(),
    destino: d.destino.trim().toUpperCase(),
    hora_encendido: d.horaEncendido,
    hora_apagado: d.horaApagado,
    hora_despegue: d.horaDespegue,
    hora_aterrizaje: d.horaAterrizaje,
    tiempo_total_min: d.tiempoTotalMin,
    tiempo_vuelo_min: d.tiempoVueloMin,
    tiempo_visual_min: d.tiempoVisualMin,
    tiempo_instrumentos_min: d.tiempoInstrumentosMin,
    tipo_vuelo: d.tipoVuelo,
    tipo_vuelo_otro: d.tipoVuelo === 'otro' ? textoONulo(d.tipoVueloOtro) : null,
    numero_hoja: textoONulo(d.numeroHoja),
    combustible_tipo: c?.tipo ?? null,
    combustible_tanqueado: c?.tanqueado?.valor ?? null,
    combustible_tanqueado_unidad: c?.tanqueado?.unidad ?? null,
    combustible_total: c?.total?.valor ?? null,
    combustible_total_unidad: c?.total?.unidad ?? null,
    combustible_remanente: c?.remanente?.valor ?? null,
    combustible_remanente_unidad: c?.remanente?.unidad ?? null,
    observaciones: textoONulo(d.observaciones),
  } satisfies Omit<TablesInsert<'vuelos'>, 'id'>
}

/** Textos de los errores de la base al registrar un vuelo. */
const MENSAJES_REGISTRO: Partial<Record<MotivoError, string>> = {
  sin_permiso:
    'No tienes permiso para registrar este vuelo. Un piloto solo puede registrar vuelos en los que participa.',
  relacionado:
    'El aeropuerto, la aeronave o algún tripulante ya no existe en la lista. Recarga la página e inténtalo de nuevo.',
  datos_invalidos:
    'Algún dato del vuelo no es válido. Revisa las horas, los tiempos y el combustible.',
}

/**
 * Guarda el vuelo y devuelve su id. El trigger de la base marca VUELO en la programación de
 * piloto y copiloto (P10) y el tiempo de vuelo suma a las horas de la aeronave.
 */
export async function registrarVuelo(datos: DatosVuelo): Promise<string> {
  const { data, error } = await supabase
    .from('vuelos')
    .insert(aFilaVuelo(datos))
    .select('id')
    .single()
  if (error) throw aErrorDeDatos(error, MENSAJES_REGISTRO)
  return data.id
}

/** Intenta borrar archivos de Storage; si no puede (el piloto no borra), no falla. */
async function borrarArchivos(rutas: readonly string[]): Promise<void> {
  try {
    await supabase.storage.from(BUCKET_VUELOS).remove([...rutas])
  } catch {
    // Queda huérfano: nadie lo ve sin su fila en adjuntos.
  }
}

/**
 * Sube un documento del vuelo: primero el archivo a Storage (<vuelo_id>/<uuid>-<nombre
 * seguro>) y luego su fila en adjuntos. Rechaza antes de subir lo que no sea PDF, JPG o PNG y lo
 * que pase de 10 MB (el bucket tiene las mismas restricciones).
 */
async function subirAdjuntoDeVuelo(vueloId: string, archivo: File): Promise<void> {
  const problema = problemaDeArchivo(archivo)
  if (problema === 'tipo') throw new ErrorDeDatos('tipo_no_permitido', MENSAJE_TIPO_NO_PERMITIDO)
  if (problema === 'tamano') throw new ErrorDeDatos('archivo_grande', MENSAJE_ARCHIVO_GRANDE)

  const ruta = `${vueloId}/${crypto.randomUUID()}-${nombreDeArchivoSeguro(archivo.name)}`
  const { error: errorSubida } = await supabase.storage
    .from(BUCKET_VUELOS)
    .upload(ruta, archivo, { upsert: false })
  if (errorSubida) {
    throw aErrorDeDatos(errorSubida, {
      sin_permiso: 'No tienes permiso para adjuntar archivos a este vuelo.',
      archivo_grande: MENSAJE_ARCHIVO_GRANDE,
      tipo_no_permitido: MENSAJE_TIPO_NO_PERMITIDO,
    })
  }
  const { error } = await supabase.from('adjuntos').insert({
    bucket: BUCKET_VUELOS,
    vuelo_id: vueloId,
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

/**
 * Sube los documentos de un vuelo ya guardado, uno por uno. Un archivo que falla no impide los
 * demás ni deshace el vuelo: se devuelve la lista de los que no se pudieron adjuntar.
 */
export async function subirAdjuntosDeVuelo(
  vueloId: string,
  archivos: readonly File[],
): Promise<ResultadoAdjuntos> {
  const resultado: ResultadoAdjuntos = { subidos: 0, fallidos: [] }
  for (const archivo of archivos) {
    try {
      await subirAdjuntoDeVuelo(vueloId, archivo)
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

/**
 * Función segura estado_programado_del_dia: de las personas indicadas, las que tienen LIBRE o
 * VACACIONES programado ese día. El piloto no puede leer la programación de otros; la función
 * devuelve solo eso y solo para las personas del vuelo.
 */
export async function consultarEstadosDelDia(
  fecha: string,
  tripulantes: readonly string[],
): Promise<DiaProgramado[]> {
  const { data, error } = await supabase.rpc('estado_programado_del_dia', {
    p_fecha: fecha,
    p_tripulantes: [...tripulantes],
  })
  if (error) throw aErrorDeDatos(error)
  return (data ?? []).map((d) => ({ tripulanteId: d.tripulante_id, estado: d.estado }))
}

/**
 * Función segura horas_para_limites: tiempo total ya registrado por día de las personas
 * indicadas, desde el inicio del año o trimestre. El piloto no puede leer los vuelos de otros.
 */
export async function consultarHorasPrevias(
  fecha: string,
  tripulantes: readonly string[],
): Promise<HorasPrevias[]> {
  const { data, error } = await supabase.rpc('horas_para_limites', {
    p_fecha: fecha,
    p_tripulantes: [...tripulantes],
  })
  if (error) throw aErrorDeDatos(error)
  return (data ?? []).map((h) => ({
    tripulanteId: h.tripulante_id,
    fecha: h.fecha,
    minutos: h.minutos,
    origen: h.origen === 'importada' ? 'importada' : 'vuelo',
  }))
}
