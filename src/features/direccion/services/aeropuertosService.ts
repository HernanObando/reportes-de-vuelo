/**
 * Lista de aeropuertos en Supabase (ADR-0005): tabla aeropuertos. RLS (ADR-0002): todos los
 * roles leen; el director y el admin crean, editan y eliminan. vuelos.origen y vuelos.destino
 * son clave foránea del código OACI: la base impide eliminar o cambiar el código de un
 * aeropuerto que algún vuelo use. Cada función lanza ErrorDeDatos con el mensaje en español.
 */
import { supabase } from '@/lib/supabase'
import type { Tables, TablesInsert } from '@/lib/database.types'
import { aErrorDeDatos, exigirFila } from '@/lib/errores'
import type { Aeropuerto, DatosAeropuerto } from '../types'

type FilaAeropuerto = Pick<Tables<'aeropuertos'>, 'id' | 'codigo_oaci' | 'descripcion' | 'activo'>

function aAeropuerto(f: FilaAeropuerto): Aeropuerto {
  return { id: f.id, codigoOaci: f.codigo_oaci, descripcion: f.descripcion, activo: f.activo }
}

/** Código como lo exige el CHECK de la tabla: sin espacios y en mayúsculas. */
export function normalizarCodigoOaci(codigo: string): string {
  return codigo.trim().toUpperCase()
}

function aFilaAeropuerto(datos: DatosAeropuerto) {
  return {
    codigo_oaci: normalizarCodigoOaci(datos.codigoOaci),
    descripcion: datos.descripcion.trim(),
    activo: datos.activo,
  } satisfies Omit<TablesInsert<'aeropuertos'>, 'id'>
}

const mensajeDuplicado = (datos: DatosAeropuerto) =>
  `Ya existe un aeropuerto con el código ${normalizarCodigoOaci(datos.codigoOaci)}.`

const SIN_PERMISO = 'Solo Dirección puede modificar la lista de aeropuertos.'

/** Todos los aeropuertos, por código. */
export async function listarAeropuertos(): Promise<Aeropuerto[]> {
  const { data, error } = await supabase
    .from('aeropuertos')
    .select('id, codigo_oaci, descripcion, activo')
    .order('codigo_oaci')
  if (error) throw aErrorDeDatos(error)
  return (data ?? []).map(aAeropuerto)
}

export async function crearAeropuerto(datos: DatosAeropuerto): Promise<void> {
  const { error } = await supabase.from('aeropuertos').insert(aFilaAeropuerto(datos))
  if (error) {
    throw aErrorDeDatos(error, { sin_permiso: SIN_PERMISO, duplicado: mensajeDuplicado(datos) })
  }
}

/**
 * Edita el aeropuerto. El código no se puede cambiar si un vuelo lo usa: lo impide la clave
 * foránea de vuelos.origen y vuelos.destino (23503, ON UPDATE RESTRICT; ADR-0005, decisión 22).
 */
export async function actualizarAeropuerto(
  aeropuerto: Pick<Aeropuerto, 'id' | 'codigoOaci'>,
  datos: DatosAeropuerto,
): Promise<void> {
  const { data, error } = await supabase
    .from('aeropuertos')
    .update(aFilaAeropuerto(datos))
    .eq('id', aeropuerto.id)
    .select('id')
  if (error) {
    throw aErrorDeDatos(error, {
      duplicado: mensajeDuplicado(datos),
      relacionado: `No se puede cambiar el código: hay vuelos con ${aeropuerto.codigoOaci} como origen o destino.`,
    })
  }
  exigirFila(data, 'No se guardó: el aeropuerto no existe o no tienes permiso para modificarlo.')
}

/** Activa o desactiva el aeropuerto (los inactivos no se sugieren en los vuelos). */
export async function cambiarActivoAeropuerto(id: string, activo: boolean): Promise<void> {
  const { data, error } = await supabase
    .from('aeropuertos')
    .update({ activo })
    .eq('id', id)
    .select('id')
  if (error) throw aErrorDeDatos(error)
  exigirFila(data, 'No se guardó: el aeropuerto no existe o no tienes permiso para modificarlo.')
}

/** Elimina el aeropuerto. Si un vuelo lo usa como origen o destino, la base lo rechaza (23503). */
export async function eliminarAeropuerto(
  aeropuerto: Pick<Aeropuerto, 'id' | 'codigoOaci'>,
): Promise<void> {
  const { data, error } = await supabase
    .from('aeropuertos')
    .delete()
    .eq('id', aeropuerto.id)
    .select('id')
  if (error) {
    throw aErrorDeDatos(error, {
      relacionado: `No se puede eliminar ${aeropuerto.codigoOaci}: hay vuelos que lo usan como origen o destino. Desactívalo para que no se sugiera más.`,
    })
  }
  exigirFila(data, 'No se eliminó: el aeropuerto no existe o no tienes permiso para eliminarlo.')
}
