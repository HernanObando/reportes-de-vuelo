/**
 * Datos del registro de vuelo en Supabase (ADR-0005, ADR-0006): vuelos, sus adjuntos (tabla
 * adjuntos + bucket privado vuelos-adjuntos), el directorio de la tripulación y las dos
 * funciones seguras de los avisos. La seguridad la pone la base con RLS (ADR-0002): el director
 * y el admin registran cualquier vuelo; el piloto solo vuelos en los que participa. Cada función
 * lanza ErrorDeDatos con el mensaje en español.
 */
import { supabase } from '@/lib/supabase'
import type { Tables, TablesInsert } from '@/lib/database.types'
import type { TipoCombustible, UnidadCombustible } from '@/domain/combustible'
import { compararRecientesPrimero, referenciaDe } from '@/domain/referenciaHoraria'
import { horaDeLaBase } from '@/domain/tiempos'
import { aErrorDeDatos, exigirFila, type MotivoError } from '@/lib/errores'
import type { DiaProgramado, HorasPrevias } from '@/domain/avisosVuelo'
import {
  borrarArchivosDeStorage,
  quitarAdjunto,
  subirAdjunto,
  urlDeAdjunto,
} from '@/shared/services/adjuntos'
import {
  BUCKET_VUELOS,
  MAXIMO_FILAS_API,
  type CargoTripulacion,
  type DatosVuelo,
  type AdjuntoDeVuelo,
  type ResultadoAdjuntos,
  type ResultadoEliminacionVuelo,
  type TipoVuelo,
  type TripulanteDelDirectorio,
  type VueloGuardado,
} from '../types'

const MENSAJE_SIN_PERMISO_ADJUNTAR = 'No tienes permiso para adjuntar archivos a este vuelo.'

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
    referencia_horaria: d.referenciaHoraria,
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
 * Función segura asegurar_aeropuerto: el origen y el destino se escriben a mano y, si el aeropuerto no
 * existe, se crea (activo, «Sin descripción») para respetar la clave foránea del vuelo. El piloto no
 * puede insertar en aeropuertos (RLS): por eso es una función de la base que solo inserta si no existe.
 */
async function asegurarAeropuertos(datos: Pick<DatosVuelo, 'origen' | 'destino'>): Promise<void> {
  const codigos = new Set([datos.origen, datos.destino].map((c) => c.trim().toUpperCase()))
  for (const codigo of codigos) {
    const { error } = await supabase.rpc('asegurar_aeropuerto', { p_codigo: codigo })
    if (error) throw aErrorDeDatos(error, MENSAJES_REGISTRO)
  }
}

/**
 * Guarda el vuelo y devuelve su id. El trigger de la base marca VUELO en la programación de
 * piloto y copiloto (P10) y el tiempo de vuelo suma a las horas de la aeronave.
 */
export async function registrarVuelo(datos: DatosVuelo): Promise<string> {
  await asegurarAeropuertos(datos)
  const { data, error } = await supabase
    .from('vuelos')
    .insert(aFilaVuelo(datos))
    .select('id')
    .single()
  if (error) throw aErrorDeDatos(error, MENSAJES_REGISTRO)
  return data.id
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
      await subirAdjunto(
        BUCKET_VUELOS,
        { columna: 'vuelo_id', id: vueloId },
        archivo,
        MENSAJE_SIN_PERMISO_ADJUNTAR,
      )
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
    // 'externo': vuelos externos (Fase 9.3b, migración 20261214120000).
    origen: h.origen === 'importada' || h.origen === 'externo' ? h.origen : 'vuelo',
  }))
}

// ───────── Historial, edición y eliminación (Fase 4.2) ─────────

type FilaVuelo = Tables<'vuelos'>

const TIPOS: readonly TipoVuelo[] = ['ferry', 'survey', 'test_flight', 'entrenamiento', 'otro']
const COLUMNAS_VUELO =
  'id, fecha, aeronave_id, piloto_id, copiloto_id, operador, origen, destino, hora_encendido, hora_apagado, hora_despegue, hora_aterrizaje, referencia_horaria, tiempo_total_min, tiempo_vuelo_min, tiempo_visual_min, tiempo_instrumentos_min, tipo_vuelo, tipo_vuelo_otro, numero_hoja, combustible_tipo, combustible_tanqueado, combustible_tanqueado_unidad, combustible_total, combustible_total_unidad, combustible_remanente, combustible_remanente_unidad, observaciones, fuente_importacion'

function cantidad(valor: number | null, unidad: string | null) {
  return valor === null
    ? null
    : { valor, unidad: (unidad === 'gal' ? 'gal' : 'lb') as UnidadCombustible }
}

/** Fila de la base → vuelo de la app (los vuelos importados pueden traer horas vacías). */
function deFilaVuelo(f: FilaVuelo): VueloGuardado {
  const hayCombustible =
    f.combustible_tipo !== null ||
    f.combustible_tanqueado !== null ||
    f.combustible_total !== null ||
    f.combustible_remanente !== null
  return {
    id: f.id,
    fecha: f.fecha,
    aeronaveId: f.aeronave_id,
    pilotoId: f.piloto_id,
    copilotoId: f.copiloto_id,
    operador: f.operador,
    origen: f.origen,
    destino: f.destino,
    // La base devuelve las horas como «HH:MM:SS»; la app trabaja en «HH:MM» (H-01).
    horaEncendido: horaDeLaBase(f.hora_encendido),
    horaApagado: horaDeLaBase(f.hora_apagado),
    horaDespegue: horaDeLaBase(f.hora_despegue),
    horaAterrizaje: horaDeLaBase(f.hora_aterrizaje),
    referenciaHoraria: referenciaDe(f.referencia_horaria),
    tiempoTotalMin: f.tiempo_total_min,
    tiempoVueloMin: f.tiempo_vuelo_min,
    tiempoVisualMin: f.tiempo_visual_min,
    tiempoInstrumentosMin: f.tiempo_instrumentos_min,
    tipoVuelo: (TIPOS as readonly (string | null)[]).includes(f.tipo_vuelo)
      ? (f.tipo_vuelo as TipoVuelo)
      : 'otro',
    tipoVueloOtro: f.tipo_vuelo_otro,
    numeroHoja: f.numero_hoja,
    combustible: hayCombustible
      ? {
          tipo: (f.combustible_tipo as TipoCombustible | null) ?? null,
          tanqueado: cantidad(f.combustible_tanqueado, f.combustible_tanqueado_unidad),
          total: cantidad(f.combustible_total, f.combustible_total_unidad),
          remanente: cantidad(f.combustible_remanente, f.combustible_remanente_unidad),
        }
      : null,
    observaciones: f.observaciones,
    fuenteImportacion: f.fuente_importacion,
  }
}

/** Primer y último día del mes "AAAA-MM". */
function limitesDelMes(mes: string): { desde: string; hasta: string } {
  const [anio, m] = mes.split('-').map(Number)
  const ultimo = new Date(Date.UTC(anio, m, 0)).getUTCDate()
  return { desde: `${mes}-01`, hasta: `${mes}-${String(ultimo).padStart(2, '0')}` }
}

/**
 * Vuelos por fecha descendente y, dentro del día, por hora Colombia (ADR-0020), de un mes
 * ("AAAA-MM") o de todos (null). La base decide qué ve cada rol (RLS): el director y el admin ven
 * todos; el piloto solo los suyos.
 */
export async function listarVuelos(mes: string | null): Promise<VueloGuardado[]> {
  let consulta = supabase.from('vuelos').select(COLUMNAS_VUELO)
  if (mes) {
    const { desde, hasta } = limitesDelMes(mes)
    consulta = consulta.gte('fecha', desde).lte('fecha', hasta)
  }
  const { data, error } = await consulta
    .order('fecha', { ascending: false })
    .order('hora_encendido', { ascending: false })
    .limit(MAXIMO_FILAS_API)
  if (error) throw aErrorDeDatos(error)
  return ((data ?? []) as unknown as FilaVuelo[]).map(deFilaVuelo).sort(compararRecientesPrimero)
}

/**
 * Todos los vuelos de un mes ("AAAA-MM") o de todos (null), por páginas: la exportación no
 * puede quedarse en las primeras MAXIMO_FILAS_API filas.
 */
export async function listarTodosLosVuelos(mes: string | null): Promise<VueloGuardado[]> {
  const filas: FilaVuelo[] = []
  for (let desde = 0; ; desde += MAXIMO_FILAS_API) {
    let consulta = supabase.from('vuelos').select(COLUMNAS_VUELO)
    if (mes) {
      const limites = limitesDelMes(mes)
      consulta = consulta.gte('fecha', limites.desde).lte('fecha', limites.hasta)
    }
    const { data, error } = await consulta
      .order('fecha', { ascending: false })
      .order('hora_encendido', { ascending: false })
      .order('id')
      .range(desde, desde + MAXIMO_FILAS_API - 1)
    if (error) throw aErrorDeDatos(error)
    const pagina = (data ?? []) as unknown as FilaVuelo[]
    filas.push(...pagina)
    if (pagina.length < MAXIMO_FILAS_API) {
      return filas.map(deFilaVuelo).sort(compararRecientesPrimero)
    }
  }
}

/** Documentos de un vuelo. */
export async function listarAdjuntosDeVuelo(vueloId: string): Promise<AdjuntoDeVuelo[]> {
  const { data, error } = await supabase
    .from('adjuntos')
    .select('id, ruta, nombre_archivo, tipo_mime, tamano_bytes')
    .eq('vuelo_id', vueloId)
    .order('created_at')
  if (error) throw aErrorDeDatos(error)
  return (data ?? []).map((a) => ({
    id: a.id,
    ruta: a.ruta,
    nombreArchivo: a.nombre_archivo,
    tipoMime: a.tipo_mime,
    tamanoBytes: a.tamano_bytes,
  }))
}

/** Guarda los cambios de un vuelo. Solo el director y el admin pueden (RLS). */
export async function actualizarVuelo(id: string, datos: DatosVuelo): Promise<void> {
  await asegurarAeropuertos(datos)
  const { data, error } = await supabase
    .from('vuelos')
    .update(aFilaVuelo(datos))
    .eq('id', id)
    .select('id')
  if (error) throw aErrorDeDatos(error, MENSAJES_REGISTRO)
  exigirFila(data, 'No se guardó: el vuelo no existe o no tienes permiso para editarlo.')
}

/**
 * Elimina un vuelo y sus documentos. Primero se leen las rutas, luego se borra el vuelo (sus
 * filas de adjuntos se borran en cascada) y al final los archivos de Storage; si alguno no se
 * puede borrar, queda huérfano y se informa cuántos.
 */
export async function eliminarVuelo(id: string): Promise<ResultadoEliminacionVuelo> {
  const adjuntos = await listarAdjuntosDeVuelo(id)
  const { data, error } = await supabase.from('vuelos').delete().eq('id', id).select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se eliminó: el vuelo no existe o no tienes permiso para eliminarlo.')
  return borrarArchivosDeStorage(
    BUCKET_VUELOS,
    adjuntos.map((a) => a.ruta),
  )
}

/** Quita un documento del vuelo: su fila y luego el archivo. */
export function quitarAdjuntoDeVuelo(adjunto: Pick<AdjuntoDeVuelo, 'id' | 'ruta'>) {
  return quitarAdjunto(BUCKET_VUELOS, adjunto)
}

/** URL temporal para ver o descargar un documento del vuelo. */
export function urlDeAdjuntoDeVuelo(ruta: string, nombreDescarga?: string): Promise<string> {
  return urlDeAdjunto(BUCKET_VUELOS, ruta, nombreDescarga)
}

/** Un vuelo por id, o null si no existe o el rol no puede verlo (RLS). */
export async function obtenerVuelo(id: string): Promise<VueloGuardado | null> {
  const { data, error } = await supabase
    .from('vuelos')
    .select(COLUMNAS_VUELO)
    .eq('id', id)
    .maybeSingle()
  if (error) throw aErrorDeDatos(error)
  return data ? deFilaVuelo(data as unknown as FilaVuelo) : null
}
