/**
 * Programación de tripulaciones (Fase 6, ADR-0009): tabla programacion_dias, y los vuelos y
 * horas importadas del mes para saber qué días tienen vuelo reportado. La seguridad la pone
 * la base (RLS): el director y el admin leen y escriben todo; el tripulante solo lee lo suyo.
 * Cada función lanza ErrorDeDatos en español.
 */
import { supabase } from '@/lib/supabase'
import { aErrorDeDatos } from '@/lib/errores'
import { diasDelMes } from '@/domain/horas'
import type { EstadoProgramacion } from '@/domain/programacion'
import {
  TAMANO_PAGINA_API,
  type DatosProgramacionMes,
  type FilaProgramacion,
  type LoteDeProgramacion,
} from '../types'

const MENSAJE_SIN_PERMISO = 'Solo el director y el administrador pueden cambiar la programación.'

interface RespuestaPagina<T> {
  data: T[] | null
  error: unknown
}

/** Pide páginas de TAMANO_PAGINA_API filas hasta que una venga incompleta. */
async function leerTodas<T>(
  pedir: (desde: number, hasta: number) => PromiseLike<RespuestaPagina<T>>,
): Promise<T[]> {
  const filas: T[] = []
  for (let desde = 0; ; desde += TAMANO_PAGINA_API) {
    const { data, error } = await pedir(desde, desde + TAMANO_PAGINA_API - 1)
    if (error) throw aErrorDeDatos(error)
    const pagina = data ?? []
    filas.push(...pagina)
    if (pagina.length < TAMANO_PAGINA_API) return filas
  }
}

/** Primer y último día "AAAA-MM-DD" del mes "AAAA-MM". */
export function limitesDelMes(anioMes: string): { desde: string; hasta: string } {
  return { desde: `${anioMes}-01`, hasta: `${anioMes}-${diasDelMes(anioMes)}` }
}

interface FilaBase {
  id: string
  tripulante_id: string
  fecha: string
  estado_programado: string | null
  estado_cumplido: string | null
}

const deFila = (f: FilaBase): FilaProgramacion => ({
  id: f.id,
  tripulanteId: f.tripulante_id,
  fecha: f.fecha,
  estadoProgramado: f.estado_programado as EstadoProgramacion | null,
  estadoCumplido: f.estado_cumplido as EstadoProgramacion | null,
})

/** Filas de programación de un mes. */
export async function leerFilasDelMes(anioMes: string): Promise<FilaProgramacion[]> {
  const { desde, hasta } = limitesDelMes(anioMes)
  const filas = await leerTodas<FilaBase>((primera, ultima) =>
    supabase
      .from('programacion_dias')
      .select('id, tripulante_id, fecha, estado_programado, estado_cumplido')
      .gte('fecha', desde)
      .lte('fecha', hasta)
      .order('fecha')
      .order('id')
      .range(primera, ultima),
  )
  return filas.map(deFila)
}

/** Programación, vuelos y horas importadas del mes "AAAA-MM". */
export async function consultarProgramacionDelMes(anioMes: string): Promise<DatosProgramacionMes> {
  const { desde, hasta } = limitesDelMes(anioMes)
  const [filas, vuelos, importadas] = await Promise.all([
    leerFilasDelMes(anioMes),
    leerTodas<{
      fecha: string
      piloto_id: string
      copiloto_id: string | null
      tiempo_total_min: number
    }>((primera, ultima) =>
      supabase
        .from('vuelos')
        .select('fecha, piloto_id, copiloto_id, tiempo_total_min')
        .gte('fecha', desde)
        .lte('fecha', hasta)
        .order('fecha')
        .order('id')
        .range(primera, ultima),
    ),
    leerTodas<{ tripulante_id: string; fecha: string; minutos: number }>((primera, ultima) =>
      supabase
        .from('horas_importadas')
        .select('tripulante_id, fecha, minutos')
        .gte('fecha', desde)
        .lte('fecha', hasta)
        .order('fecha')
        .order('id')
        .range(primera, ultima),
    ),
  ])
  return {
    filas,
    vuelos: vuelos.map((v) => ({
      fecha: v.fecha,
      pilotoId: v.piloto_id,
      copilotoId: v.copiloto_id,
      tiempoTotalMin: v.tiempo_total_min,
    })),
    importadas: importadas.map((h) => ({
      tripulanteId: h.tripulante_id,
      fecha: h.fecha,
      minutos: h.minutos,
    })),
  }
}

/**
 * Guarda un lote de cambios: como máximo dos upserts por columna (poner y vaciar) y un borrado
 * por tripulante.
 * Cada upsert lleva solo su columna, así no se pisa la otra (la programada no toca el ajuste
 * de la cumplida ni al revés). Las filas que quedan sin estados se borran.
 */
export async function guardarLote(lote: LoteDeProgramacion): Promise<void> {
  // Primero lo que pone un estado y después lo que vacía una columna: así una fila nunca queda
  // un instante sin ningún estado (la base lo rechazaría).
  const conflicto = { onConflict: 'tripulante_id,fecha' }
  for (const conValor of [true, false]) {
    const programada = lote.programada.filter((d) => (d.estado !== null) === conValor)
    if (programada.length > 0) {
      const { error } = await supabase.from('programacion_dias').upsert(
        programada.map((d) => ({
          tripulante_id: d.tripulanteId,
          fecha: d.fecha,
          estado_programado: d.estado,
        })),
        conflicto,
      )
      if (error) throw aErrorDeDatos(error, { sin_permiso: MENSAJE_SIN_PERMISO })
    }
    const cumplida = lote.cumplida.filter((d) => (d.estado !== null) === conValor)
    if (cumplida.length > 0) {
      const { error } = await supabase.from('programacion_dias').upsert(
        cumplida.map((d) => ({
          tripulante_id: d.tripulanteId,
          fecha: d.fecha,
          estado_cumplido: d.estado,
        })),
        conflicto,
      )
      if (error) throw aErrorDeDatos(error, { sin_permiso: MENSAJE_SIN_PERMISO })
    }
  }
  const porTripulante = new Map<string, string[]>()
  for (const b of lote.borrar) {
    porTripulante.set(b.tripulanteId, [...(porTripulante.get(b.tripulanteId) ?? []), b.fecha])
  }
  for (const [tripulanteId, fechas] of porTripulante) {
    const { error } = await supabase
      .from('programacion_dias')
      .delete()
      .eq('tripulante_id', tripulanteId)
      .in('fecha', fechas)
    if (error) throw aErrorDeDatos(error, { sin_permiso: MENSAJE_SIN_PERMISO })
  }
}

/**
 * Quita los ajustes de la cumplida del mes de estos tripulantes, como `resetC` (l. 342): las
 * filas que solo tenían ajuste se borran; en las demás el ajuste queda vacío.
 */
export async function restablecerCumplida(
  anioMes: string,
  tripulanteIds: readonly string[],
): Promise<void> {
  const ids = new Set(tripulanteIds)
  const conAjuste = (await leerFilasDelMes(anioMes)).filter(
    (f) => ids.has(f.tripulanteId) && f.estadoCumplido !== null,
  )
  const borrar = conAjuste.filter((f) => f.estadoProgramado === null).map((f) => f.id)
  const limpiar = conAjuste.filter((f) => f.estadoProgramado !== null).map((f) => f.id)
  if (borrar.length > 0) {
    const { error } = await supabase.from('programacion_dias').delete().in('id', borrar)
    if (error) throw aErrorDeDatos(error, { sin_permiso: MENSAJE_SIN_PERMISO })
  }
  if (limpiar.length > 0) {
    const { error } = await supabase
      .from('programacion_dias')
      .update({ estado_cumplido: null })
      .in('id', limpiar)
    if (error) throw aErrorDeDatos(error, { sin_permiso: MENSAJE_SIN_PERMISO })
  }
}
