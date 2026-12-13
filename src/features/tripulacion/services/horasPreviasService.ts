/**
 * Horas previas del piloto (Fase 9.3a, ADR-0019): lo que trae su bitácora en papel hasta la fecha
 * de corte, por columna de la bitácora. Tabla horas_previas_tripulante (una fila por tripulante).
 * RLS: director y admin leen y escriben; el tripulante solo lee las suyas (Mis Datos).
 */
import { horasEnCero, type HorasDeBitacora, type HorasPrevias } from '@/domain/bitacora'
import { aErrorDeDatos, exigirFila } from '@/lib/errores'
import type { Tables, TablesInsert } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

type FilaHorasPrevias = Tables<'horas_previas_tripulante'>

/** Columna de la tabla de cada columna de horas de la bitácora. */
const COLUMNA_DE_LA_TABLA = {
  simulador: 'simulador_min',
  escuelaDobleComando: 'escuela_doble_comando_min',
  escuelaSolo: 'escuela_solo_min',
  escuelaNoche: 'escuela_noche_min',
  escuelaInstrumentosSim: 'escuela_instrumentos_sim_min',
  copilotoDia: 'copiloto_dia_min',
  copilotoNoche: 'copiloto_noche_min',
  copilotoInstrumentos: 'copiloto_instrumentos_min',
  autonomoDia: 'autonomo_dia_min',
  autonomoNoche: 'autonomo_noche_min',
  autonomoInstrumentos: 'autonomo_instrumentos_min',
  tiempoTotal: 'tiempo_total_min',
} as const satisfies Record<keyof HorasDeBitacora, keyof FilaHorasPrevias>

const COLUMNAS = ['fecha_corte', ...Object.values(COLUMNA_DE_LA_TABLA)].join(', ')

const CLAVES = Object.keys(COLUMNA_DE_LA_TABLA) as (keyof HorasDeBitacora)[]

export function armarHorasPrevias(
  fila: Pick<FilaHorasPrevias, 'fecha_corte' | (typeof COLUMNA_DE_LA_TABLA)[keyof HorasDeBitacora]>,
): HorasPrevias {
  const horas = horasEnCero()
  for (const clave of CLAVES) horas[clave] = fila[COLUMNA_DE_LA_TABLA[clave]]
  return { fechaCorte: fila.fecha_corte, horas }
}

/** Horas previas del tripulante, o null si nunca se cargaron. */
export async function consultarHorasPrevias(tripulanteId: string): Promise<HorasPrevias | null> {
  const { data, error } = await supabase
    .from('horas_previas_tripulante')
    .select(COLUMNAS)
    .eq('tripulante_id', tripulanteId)
    .maybeSingle()
  if (error) throw aErrorDeDatos(error)
  return data ? armarHorasPrevias(data as unknown as FilaHorasPrevias) : null
}

/** Crea o reemplaza las horas de la última bitácora (solo director y admin, por RLS). */
export async function guardarHorasPrevias(
  tripulanteId: string,
  previas: HorasPrevias,
): Promise<void> {
  const fila: TablesInsert<'horas_previas_tripulante'> = {
    tripulante_id: tripulanteId,
    fecha_corte: previas.fechaCorte,
  }
  for (const clave of CLAVES) fila[COLUMNA_DE_LA_TABLA[clave]] = previas.horas[clave]
  const { data, error } = await supabase
    .from('horas_previas_tripulante')
    .upsert(fila, { onConflict: 'tripulante_id' })
    .select('id')
  if (error) {
    throw aErrorDeDatos(error, {
      sin_permiso:
        'Solo el director de operaciones o el administrador pueden cambiar las horas de la última bitácora.',
    })
  }
  exigirFila(
    data,
    'No se guardaron las horas de la última bitácora: no tienes permiso para cambiarlas.',
  )
}
