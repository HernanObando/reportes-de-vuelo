/**
 * Datos de Aerocivil → Estadísticas (Fase 8.1, ADR-0013): lee los vuelos de los últimos 12
 * meses con tiempos, tipo y combustible, más aeronaves, tripulación y horas importadas del mes.
 * Las cifras se calculan en src/domain (estadisticas.ts y cartas.ts). La seguridad la pone la
 * base (RLS): el director y el admin leen todo. Lanza ErrorDeDatos en español.
 */
import type { DatosCombustible, TipoCombustible, UnidadCombustible } from '@/domain/combustible'
import { inicioDeLaComparacion } from '@/domain/estadisticas'
import { finDelMes } from '@/domain/reportesAerocivil'
import { aErrorDeDatos } from '@/lib/errores'
import { supabase } from '@/lib/supabase'
import { TIPOS_VUELO } from '@/features/vuelos'
import type { DatosDeEstadisticas, VueloDeEstadistica } from '../types'
import { leerTodas } from './lecturas'

interface FilaVuelo {
  fecha: string
  aeronave_id: string
  piloto_id: string
  copiloto_id: string | null
  tiempo_total_min: number
  tiempo_vuelo_min: number
  tiempo_visual_min: number | null
  tiempo_instrumentos_min: number | null
  tipo_vuelo: string | null
  combustible_tipo: string | null
  combustible_tanqueado: number | null
  combustible_tanqueado_unidad: string | null
}

const COLUMNAS =
  'fecha, aeronave_id, piloto_id, copiloto_id, tiempo_total_min, tiempo_vuelo_min, tiempo_visual_min, tiempo_instrumentos_min, tipo_vuelo, combustible_tipo, combustible_tanqueado, combustible_tanqueado_unidad'

/** Etiqueta del tipo de vuelo ("Ferry"…); sin tipo: null. */
function etiquetaDeTipo(tipo: string | null): string | null {
  if (!tipo) return null
  return TIPOS_VUELO.find((t) => t.valor === tipo)?.etiqueta ?? tipo
}

function aVuelo(f: FilaVuelo): VueloDeEstadistica {
  const combustible: DatosCombustible | null =
    f.combustible_tanqueado === null
      ? null
      : {
          tipo: (f.combustible_tipo as TipoCombustible | null) ?? null,
          tanqueado: {
            valor: Number(f.combustible_tanqueado),
            unidad: (f.combustible_tanqueado_unidad as UnidadCombustible | null) ?? 'lb',
          },
          total: null,
          remanente: null,
        }
  return {
    fecha: f.fecha,
    aeronaveId: f.aeronave_id,
    pilotoId: f.piloto_id,
    copilotoId: f.copiloto_id,
    tiempoTotalMin: f.tiempo_total_min,
    tiempoVueloMin: f.tiempo_vuelo_min,
    tiempoVisualMin: f.tiempo_visual_min,
    tiempoInstrumentosMin: f.tiempo_instrumentos_min,
    tipoVuelo: etiquetaDeTipo(f.tipo_vuelo),
    combustible,
  }
}

/** Todo lo que necesita la pantalla de estadísticas para el mes "AAAA-MM". */
export async function consultarEstadisticas(anioMes: string): Promise<DatosDeEstadisticas> {
  const desde = inicioDeLaComparacion(anioMes)
  const hasta = finDelMes(anioMes)
  const [vuelos, aeronaves, tripulantes, importadas] = await Promise.all([
    leerTodas<FilaVuelo>((primera, ultima) =>
      supabase
        .from('vuelos')
        .select(COLUMNAS)
        .gte('fecha', desde)
        .lte('fecha', hasta)
        .order('fecha')
        .order('id')
        .range(primera, ultima),
    ),
    supabase.from('aeronaves').select('id, matricula, modelo').order('matricula'),
    supabase.from('tripulantes_directorio').select('id, nombre').order('nombre'),
    leerTodas<{ tripulante_id: string; fecha: string; minutos: number }>((primera, ultima) =>
      supabase
        .from('horas_importadas')
        .select('tripulante_id, fecha, minutos')
        .gte('fecha', `${anioMes}-01`)
        .lte('fecha', hasta)
        .order('fecha')
        .order('id')
        .range(primera, ultima),
    ),
  ])
  if (aeronaves.error) throw aErrorDeDatos(aeronaves.error)
  if (tripulantes.error) throw aErrorDeDatos(tripulantes.error)
  return {
    vuelos: vuelos.map(aVuelo),
    aeronaves: aeronaves.data ?? [],
    tripulantes: (tripulantes.data ?? []).map((t) => ({ id: t.id ?? '', nombre: t.nombre ?? '' })),
    importadas: importadas.map((h) => ({
      tripulanteId: h.tripulante_id,
      fecha: h.fecha,
      minutos: h.minutos,
    })),
  }
}
