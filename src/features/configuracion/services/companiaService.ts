/**
 * Datos de la compañía en Supabase (ADR-0005): tabla compania, con una sola fila (columna
 * unica). RLS (ADR-0002): todos los roles la leen; solo el admin la crea y la edita; nadie la
 * borra. El nombre y la firma del Director de operaciones los cambia solo el director
 * (Fase 9.3c, firmaService.ts): el admin no los envía. Cada función lanza ErrorDeDatos con el
 * mensaje en español.
 */
import { supabase } from '@/lib/supabase'
import type { Tables, TablesInsert } from '@/lib/database.types'
import { aErrorDeDatos, exigirFila } from '@/lib/errores'
import type { Compania, DatosCompania } from '../types'

type FilaCompania = Pick<
  Tables<'compania'>,
  | 'id'
  | 'nombre'
  | 'direccion'
  | 'web'
  | 'ciudad'
  | 'director_operaciones'
  | 'destinatario_estadistica'
  | 'codigo_control_vuelos'
  | 'revision_control_vuelos'
  | 'fecha_revision_control_vuelos'
  | 'codigo_horas'
  | 'revision_horas'
  | 'fecha_revision_horas'
  | 'codigo_programacion'
  | 'revision_programacion'
  | 'fecha_revision_programacion'
  | 'firma_ruta'
  | 'firma_usuario_id'
  | 'firma_actualizada_en'
>

// Un solo literal: supabase-js deduce el tipo de las filas a partir de este texto.
const COLUMNAS_COMPANIA =
  'id, nombre, direccion, web, ciudad, director_operaciones, destinatario_estadistica, codigo_control_vuelos, revision_control_vuelos, fecha_revision_control_vuelos, codigo_horas, revision_horas, fecha_revision_horas, codigo_programacion, revision_programacion, fecha_revision_programacion, firma_ruta, firma_usuario_id, firma_actualizada_en'

const SOLO_ADMIN = 'Solo el administrador puede cambiar los datos de la compañía.'

function aCompania(f: FilaCompania): Compania {
  return {
    id: f.id,
    nombre: f.nombre,
    direccion: f.direccion,
    web: f.web,
    ciudad: f.ciudad,
    directorOperaciones: f.director_operaciones,
    destinatarioEstadistica: f.destinatario_estadistica,
    codigoControlVuelos: f.codigo_control_vuelos,
    revisionControlVuelos: f.revision_control_vuelos,
    fechaRevisionControlVuelos: f.fecha_revision_control_vuelos,
    codigoHoras: f.codigo_horas,
    revisionHoras: f.revision_horas,
    fechaRevisionHoras: f.fecha_revision_horas,
    codigoProgramacion: f.codigo_programacion,
    revisionProgramacion: f.revision_programacion,
    fechaRevisionProgramacion: f.fecha_revision_programacion,
    firmaRuta: f.firma_ruta,
    firmaUsuarioId: f.firma_usuario_id,
    firmaActualizadaEn: f.firma_actualizada_en,
  }
}

function textoONulo(valor: string | null | undefined): string | null {
  const limpio = (valor ?? '').trim()
  return limpio === '' ? null : limpio
}

function aFilaCompania(d: DatosCompania) {
  return {
    nombre: d.nombre.trim(),
    direccion: textoONulo(d.direccion),
    web: textoONulo(d.web),
    ciudad: d.ciudad.trim(),
    destinatario_estadistica: textoONulo(d.destinatarioEstadistica),
    codigo_control_vuelos: d.codigoControlVuelos.trim(),
    revision_control_vuelos: d.revisionControlVuelos.trim(),
    fecha_revision_control_vuelos: d.fechaRevisionControlVuelos.trim(),
    codigo_horas: d.codigoHoras.trim(),
    revision_horas: d.revisionHoras.trim(),
    fecha_revision_horas: d.fechaRevisionHoras.trim(),
    codigo_programacion: d.codigoProgramacion.trim(),
    revision_programacion: d.revisionProgramacion.trim(),
    fecha_revision_programacion: d.fechaRevisionProgramacion.trim(),
  } satisfies Omit<TablesInsert<'compania'>, 'id'>
}

/** Los datos de la compañía, o null si todavía no se han guardado. */
export async function obtenerCompania(): Promise<Compania | null> {
  const { data, error } = await supabase.from('compania').select(COLUMNAS_COMPANIA).maybeSingle()
  if (error) throw aErrorDeDatos(error)
  return data ? aCompania(data) : null
}

/** Actualiza la fila (con id) o la crea si todavía no existe (sin id). Solo el admin. */
export async function guardarCompania(id: string | null, datos: DatosCompania): Promise<void> {
  const fila = aFilaCompania(datos)
  if (id) {
    const { data, error } = await supabase.from('compania').update(fila).eq('id', id).select('id')
    if (error) throw aErrorDeDatos(error, { sin_permiso: SOLO_ADMIN })
    exigirFila(data, `No se guardó. ${SOLO_ADMIN}`)
    return
  }
  const { error } = await supabase.from('compania').insert(fila)
  if (error) {
    throw aErrorDeDatos(error, {
      sin_permiso: SOLO_ADMIN,
      duplicado:
        'Los datos de la compañía ya estaban guardados. Recarga la página e inténtalo de nuevo.',
    })
  }
}
