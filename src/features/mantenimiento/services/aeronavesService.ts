/**
 * Flota en Supabase (ADR-0005): tabla aeronaves y vista aeronaves_minutos_vuelo (suma del
 * tiempo de vuelo por aeronave). La seguridad la pone la base con RLS (ADR-0002): todos los
 * roles leen; el admin crea y elimina; el director (y el admin) editan. Cada función lanza
 * ErrorDeDatos con el mensaje en español.
 */
import { supabase } from '@/lib/supabase'
import type { Tables, TablesInsert } from '@/lib/database.types'
import { aErrorDeDatos, exigirFila } from '@/lib/errores'
import { CLASES_DE_AERONAVE, type ClaseDeAeronave } from '@/domain/bitacora'
import type { Aeronave, DatosAeronave } from '../types'

type FilaAeronave = Pick<
  Tables<'aeronaves'>,
  | 'id'
  | 'matricula'
  | 'modelo'
  | 'marca'
  | 'clase'
  | 'tipo'
  | 'marca_motor'
  | 'hp'
  | 'intervalo_servicio_min'
  | 'horas_iniciales_min'
  | 'servicio_base_min'
  | 'servicio_base_inicial_min'
  | 'activa'
>
type FilaMinutosVuelo = Pick<Tables<'aeronaves_minutos_vuelo'>, 'aeronave_id' | 'minutos_vuelo'>

const COLUMNAS_AERONAVE =
  'id, matricula, modelo, marca, clase, tipo, marca_motor, hp, intervalo_servicio_min, horas_iniciales_min, servicio_base_min, servicio_base_inicial_min, activa'

/** La base solo acepta «Bimo» o «Mono» (CHECK); cualquier otro valor se trata como vacío. */
function claseDe(valor: string | null | undefined): ClaseDeAeronave | null {
  return CLASES_DE_AERONAVE.find((c) => c === valor) ?? null
}

/** Une cada aeronave con sus minutos de vuelo (0 si la vista no la trae). */
export function armarAeronaves(
  filas: readonly FilaAeronave[],
  minutos: readonly FilaMinutosVuelo[],
): Aeronave[] {
  const minutosPorAeronave = new Map<string, number>()
  for (const m of minutos) {
    if (m.aeronave_id) minutosPorAeronave.set(m.aeronave_id, Number(m.minutos_vuelo ?? 0))
  }
  return filas.map((a) => ({
    id: a.id,
    matricula: a.matricula,
    modelo: a.modelo,
    marca: a.marca ?? null,
    clase: claseDe(a.clase),
    tipo: a.tipo ?? null,
    marcaMotor: a.marca_motor ?? null,
    hp: a.hp ?? null,
    intervaloServicioMin: a.intervalo_servicio_min,
    horasInicialesMin: a.horas_iniciales_min,
    servicioBaseMin: a.servicio_base_min,
    servicioBaseInicialMin: a.servicio_base_inicial_min,
    activa: a.activa,
    minutosVuelo: minutosPorAeronave.get(a.id) ?? 0,
  }))
}

/** Toda la flota, por matrícula, con los minutos de vuelo de cada aeronave. */
export async function listarAeronaves(): Promise<Aeronave[]> {
  const [aeronaves, minutos] = await Promise.all([
    supabase.from('aeronaves').select(COLUMNAS_AERONAVE).order('matricula'),
    supabase.from('aeronaves_minutos_vuelo').select('aeronave_id, minutos_vuelo'),
  ])
  if (aeronaves.error) throw aErrorDeDatos(aeronaves.error)
  if (minutos.error) throw aErrorDeDatos(minutos.error)
  return armarAeronaves(aeronaves.data ?? [], minutos.data ?? [])
}

function textoONulo(valor: string | null | undefined): string | null {
  const limpio = (valor ?? '').trim()
  return limpio === '' ? null : limpio
}

/** Matrícula como la exige el CHECK de la tabla: sin espacios a los lados y en mayúsculas. */
function normalizarMatricula(matricula: string): string {
  return matricula.trim().toUpperCase()
}

function aFilaAeronave(datos: DatosAeronave) {
  return {
    matricula: normalizarMatricula(datos.matricula),
    modelo: textoONulo(datos.modelo),
    marca: textoONulo(datos.marca),
    clase: datos.clase,
    tipo: textoONulo(datos.tipo),
    marca_motor: textoONulo(datos.marcaMotor),
    hp: datos.hp,
    intervalo_servicio_min: datos.intervaloServicioMin,
    horas_iniciales_min: datos.horasInicialesMin,
    servicio_base_min: datos.servicioBaseMin,
    activa: datos.activa,
  } satisfies Omit<TablesInsert<'aeronaves'>, 'id'>
}

const mensajeDuplicada = (datos: DatosAeronave) =>
  `Ya existe una aeronave con la matrícula ${normalizarMatricula(datos.matricula)}.`

/** Crea la aeronave (solo el admin, por RLS) y devuelve su id. */
export async function crearAeronave(datos: DatosAeronave): Promise<string> {
  const { data, error } = await supabase
    .from('aeronaves')
    .insert(aFilaAeronave(datos))
    .select('id')
    .single()
  if (error) {
    throw aErrorDeDatos(error, {
      sin_permiso: 'Solo el administrador puede agregar aeronaves.',
      duplicado: mensajeDuplicada(datos),
    })
  }
  return data.id
}

/** Edita la aeronave (director y admin, por RLS). */
export async function actualizarAeronave(id: string, datos: DatosAeronave): Promise<void> {
  const { data, error } = await supabase
    .from('aeronaves')
    .update(aFilaAeronave(datos))
    .eq('id', id)
    .select('id')
  if (error) throw aErrorDeDatos(error, { duplicado: mensajeDuplicada(datos) })
  exigirFila(data, 'No se guardó: la aeronave no existe o no tienes permiso para modificarla.')
}

/**
 * Elimina la aeronave (solo el admin, por RLS). La base borra en cascada su historial de
 * servicios y no la deja borrar si tiene vuelos (on delete restrict).
 */
export async function eliminarAeronave(id: string): Promise<void> {
  const { data, error } = await supabase.from('aeronaves').delete().eq('id', id).select('id')
  if (error) {
    throw aErrorDeDatos(error, {
      relacionado:
        'No se puede eliminar: la aeronave tiene vuelos registrados. Desmarca «Activa» para dejar de usarla.',
    })
  }
  exigirFila(data, 'No se eliminó: la aeronave no existe o no tienes permiso para eliminarla.')
}
