/**
 * Datos para el panel y el control de horas (Fase 5.1, ADR-0007). Una sola consulta por
 * ventana de fechas (hasta 14 meses) con las pocas columnas que necesita src/domain, en
 * páginas de 1000 filas porque la API no devuelve más por consulta. La base decide qué ve
 * cada rol (RLS): el director y el admin ven todo; el piloto solo sus vuelos y sus horas.
 * Las cuentas no se hacen aquí: las hace src/domain.
 */
import { supabase } from '@/lib/supabase'
import { aErrorDeDatos } from '@/lib/errores'
import type { HorasImportadasDia } from '@/domain/horas'
import type { VueloParaPanel } from '@/domain/panelHoras'
import { TAMANO_PAGINA_API, type DatosDeHoras } from '../types'

interface RespuestaPagina<T> {
  data: T[] | null
  error: unknown
}

/** Pide páginas de TAMANO_PAGINA_API filas hasta que una venga incompleta. */
export async function leerTodas<T>(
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

async function leerVuelos(desde: string, hasta: string): Promise<VueloParaPanel[]> {
  const filas = await leerTodas((primera, ultima) =>
    supabase
      .from('vuelos')
      .select('fecha, piloto_id, copiloto_id, aeronave_id, tiempo_total_min, tiempo_vuelo_min')
      .gte('fecha', desde)
      .lte('fecha', hasta)
      .order('fecha')
      .order('id')
      .range(primera, ultima),
  )
  return filas.map((v) => ({
    fecha: v.fecha,
    pilotoId: v.piloto_id,
    copilotoId: v.copiloto_id,
    aeronaveId: v.aeronave_id,
    tiempoTotalMin: v.tiempo_total_min,
    tiempoVueloMin: v.tiempo_vuelo_min,
  }))
}

async function leerImportadas(desde: string, hasta: string): Promise<HorasImportadasDia[]> {
  const filas = await leerTodas((primera, ultima) =>
    supabase
      .from('horas_importadas')
      .select('tripulante_id, fecha, minutos')
      .gte('fecha', desde)
      .lte('fecha', hasta)
      .order('fecha')
      .order('id')
      .range(primera, ultima),
  )
  return filas.map((h) => ({ tripulanteId: h.tripulante_id, fecha: h.fecha, minutos: h.minutos }))
}

/** Vuelos y horas importadas entre dos fechas "AAAA-MM-DD" (incluidas). */
export async function consultarDatosDeHoras(desde: string, hasta: string): Promise<DatosDeHoras> {
  const [vuelos, importadas] = await Promise.all([
    leerVuelos(desde, hasta),
    leerImportadas(desde, hasta),
  ])
  return { vuelos, importadas }
}
