/**
 * Vuelos externos (Fase 9.3b, ADR-0021): tabla vuelos_externos y su soporte (opcional) en adjuntos
 * (bucket vuelos-externos-soportes). Permisos por RLS: el piloto ve y registra los suyos; director
 * y admin ven, registran, corrigen y borran todos.
 */
import { supabase } from '@/lib/supabase'
import { aErrorDeDatos, ErrorDeDatos, exigirFila } from '@/lib/errores'
import type { ClaseDeAeronave } from '@/domain/bitacora'
import { referenciaDe } from '@/domain/referenciaHoraria'
import { horaDeLaBase } from '@/domain/tiempos'
import { esCargoExterno, type CargoExterno } from '@/domain/vuelosExternos'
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
  BUCKET_VUELOS_EXTERNOS,
  MAXIMO_FILAS_API,
  type DatosVueloExterno,
  type SoporteDeVueloExterno,
  type VueloExterno,
} from '../types'

const MENSAJE_SIN_PERMISO = 'Solo puedes registrar tus propios vuelos externos.'
const MENSAJE_SIN_PERMISO_SOPORTE = 'No tienes permiso para adjuntar el soporte de este vuelo.'

const COLUMNAS =
  'id, tripulante_id, fecha, aeronave_marca, aeronave_clase, aeronave_tipo, matricula, aeronave_motor, aeronave_hp, origen, destino, compania, cargo, referencia_horaria, hora_encendido, hora_apagado, tiempo_total_min, tiempo_instrumentos_min'

const aFila = (d: DatosVueloExterno) => ({
  tripulante_id: d.tripulanteId,
  fecha: d.fecha,
  aeronave_marca: d.marca,
  aeronave_clase: d.clase,
  aeronave_tipo: d.tipo,
  matricula: d.matricula,
  aeronave_motor: d.motor,
  aeronave_hp: d.hp,
  origen: d.origen,
  destino: d.destino,
  compania: d.compania,
  cargo: d.cargo,
  referencia_horaria: d.referenciaHoraria,
  hora_encendido: d.horaEncendido,
  hora_apagado: d.horaApagado,
  tiempo_total_min: d.tiempoTotalMin,
  tiempo_instrumentos_min: d.tiempoInstrumentosMin,
})

// Los CHECK de la tabla solo dejan estos valores; si llegara otro, se muestra el primero de la lista.
const clase = (valor: string): ClaseDeAeronave => (valor === 'Mono' ? 'Mono' : 'Bimo')
const cargo = (valor: string): CargoExterno => (esCargoExterno(valor) ? valor : 'copiloto')

/** Vuelos externos por fecha descendente, cada uno con sus soportes. */
export async function listarVuelosExternos(): Promise<VueloExterno[]> {
  const { data, error } = await supabase
    .from('vuelos_externos')
    .select(COLUMNAS)
    .order('fecha', { ascending: false })
    .order('hora_encendido', { ascending: false })
    .order('id')
    .limit(MAXIMO_FILAS_API)
  if (error) throw aErrorDeDatos(error)
  const vuelos = data ?? []
  const porVuelo = new Map<string, SoporteDeVueloExterno[]>()
  if (vuelos.length > 0) {
    const { data: adjuntos, error: errorAdjuntos } = await supabase
      .from('adjuntos')
      .select('id, vuelo_externo_id, ruta, nombre_archivo')
      .in(
        'vuelo_externo_id',
        vuelos.map((v) => v.id),
      )
      .order('created_at')
    if (errorAdjuntos) throw aErrorDeDatos(errorAdjuntos)
    for (const a of adjuntos ?? []) {
      if (!a.vuelo_externo_id) continue
      const lista = porVuelo.get(a.vuelo_externo_id) ?? []
      lista.push({ id: a.id, ruta: a.ruta, nombreArchivo: a.nombre_archivo })
      porVuelo.set(a.vuelo_externo_id, lista)
    }
  }
  return vuelos.map((v) => ({
    id: v.id,
    tripulanteId: v.tripulante_id,
    fecha: v.fecha,
    marca: v.aeronave_marca,
    clase: clase(v.aeronave_clase),
    tipo: v.aeronave_tipo,
    matricula: v.matricula,
    motor: v.aeronave_motor,
    hp: v.aeronave_hp,
    origen: v.origen,
    destino: v.destino,
    compania: v.compania,
    cargo: cargo(v.cargo),
    referenciaHoraria: referenciaDe(v.referencia_horaria),
    horaEncendido: horaDeLaBase(v.hora_encendido),
    horaApagado: horaDeLaBase(v.hora_apagado),
    tiempoTotalMin: v.tiempo_total_min,
    tiempoInstrumentosMin: v.tiempo_instrumentos_min,
    soportes: porVuelo.get(v.id) ?? [],
  }))
}

/**
 * Registra un vuelo externo y, si se eligió, su soporte (opcional). El archivo se revisa antes de
 * guardar. La carpeta del archivo es el id del vuelo, así que primero se guarda el vuelo y después
 * se sube el soporte; si la subida falla, el vuelo queda guardado sin soporte (es opcional) y el
 * mensaje lo dice.
 */
export async function registrarVueloExterno(
  datos: DatosVueloExterno,
  soporte: File | null,
): Promise<void> {
  if (soporte) {
    const problema = problemaDeArchivo(soporte)
    if (problema === 'tipo') throw new ErrorDeDatos('tipo_no_permitido', MENSAJE_TIPO_NO_PERMITIDO)
    if (problema === 'tamano') throw new ErrorDeDatos('archivo_grande', MENSAJE_ARCHIVO_GRANDE)
  }

  const id = crypto.randomUUID()
  const { error } = await supabase.from('vuelos_externos').insert({ id, ...aFila(datos) })
  if (error) throw aErrorDeDatos(error, { sin_permiso: MENSAJE_SIN_PERMISO })
  if (!soporte) return

  try {
    await subirAdjunto(
      BUCKET_VUELOS_EXTERNOS,
      { columna: 'vuelo_externo_id', id },
      soporte,
      MENSAJE_SIN_PERMISO_SOPORTE,
    )
  } catch (e) {
    const motivo = e instanceof Error ? e.message : 'No se pudo subir el soporte.'
    throw new ErrorDeDatos(
      'desconocido',
      `El vuelo externo quedó guardado sin soporte: ${motivo}`,
      e,
    )
  }
}

/**
 * Guarda las correcciones de un vuelo externo (director y admin, por RLS) y, si se eligió, cambia
 * el soporte: sube el nuevo y quita los anteriores.
 */
export async function actualizarVueloExterno(
  vuelo: Pick<VueloExterno, 'id' | 'soportes'>,
  datos: DatosVueloExterno,
  soporte: File | null,
): Promise<{ archivosSinBorrar: number }> {
  const { data, error } = await supabase
    .from('vuelos_externos')
    .update(aFila(datos))
    .eq('id', vuelo.id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se guardó: el vuelo externo no existe o no tienes permiso para corregirlo.')
  if (!soporte) return { archivosSinBorrar: 0 }
  await subirAdjunto(
    BUCKET_VUELOS_EXTERNOS,
    { columna: 'vuelo_externo_id', id: vuelo.id },
    soporte,
    MENSAJE_SIN_PERMISO_SOPORTE,
  )
  let archivosSinBorrar = 0
  for (const anterior of vuelo.soportes) {
    archivosSinBorrar += (await quitarAdjunto(BUCKET_VUELOS_EXTERNOS, anterior)).archivosSinBorrar
  }
  return { archivosSinBorrar }
}

/**
 * Elimina un vuelo externo (director y admin, por RLS). Sus filas de adjuntos se borran en cascada
 * y después sus archivos de Storage; los que no se puedan borrar quedan huérfanos y se cuentan.
 */
export async function eliminarVueloExterno(
  vuelo: Pick<VueloExterno, 'id' | 'soportes'>,
): Promise<{ archivosSinBorrar: number }> {
  const { data, error } = await supabase
    .from('vuelos_externos')
    .delete()
    .eq('id', vuelo.id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se eliminó: el vuelo externo no existe o no tienes permiso para eliminarlo.')
  return borrarArchivosDeStorage(
    BUCKET_VUELOS_EXTERNOS,
    vuelo.soportes.map((s) => s.ruta),
  )
}

/** URL temporal para ver o descargar el soporte de un vuelo externo. */
export function urlDeSoporteDeVueloExterno(ruta: string, nombreDescarga?: string) {
  return urlDeAdjunto(BUCKET_VUELOS_EXTERNOS, ruta, nombreDescarga)
}
