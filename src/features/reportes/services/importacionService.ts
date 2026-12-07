/**
 * Importación de los Excel anteriores de la compañía (Fase 8.2, ADR-0014): lee el archivo en el
 * navegador, trae de la base lo necesario para compararlo (aeronaves, tripulantes, aeropuertos y
 * lo ya cargado en esas fechas), carga con la función `importar_libro` (una sola transacción) y
 * deshace con `deshacer_importacion`. La seguridad la pone la base (RLS: solo admin).
 * Lanza ErrorDeDatos en español.
 */
import {
  leerArchivo,
  rangoDeFechas,
  type ArchivoLeido,
  type CargaDeImportacion,
  type CatalogosDeImportacion,
} from '@/domain/importacion'
import type { EstadoProgramacion } from '@/domain/programacion'
import type { Json } from '@/lib/database.types'
import { aErrorDeDatos, ErrorDeDatos } from '@/lib/errores'
import { supabase } from '@/lib/supabase'
import type { Importacion } from '../types'
import { leerTodas } from './lecturas'

/** Tamaño máximo del libro que se acepta. */
export const TAMANO_MAXIMO_DEL_LIBRO = 15 * 1024 * 1024

/** Lee el libro .xlsx en el navegador y lo interpreta (paso 1: subir y detectar). */
export async function leerArchivoDeExcel(archivo: File): Promise<ArchivoLeido> {
  if (!/\.xlsx$/i.test(archivo.name)) {
    throw new ErrorDeDatos('tipo_no_permitido', 'El archivo debe ser un libro de Excel (.xlsx).')
  }
  if (archivo.size > TAMANO_MAXIMO_DEL_LIBRO) {
    throw new ErrorDeDatos('archivo_grande', 'El archivo pesa más de 15 MB.')
  }
  // JSZip se carga bajo demanda: no suma peso a la carga inicial de la app.
  const excel = await import('@/lib/excel')
  try {
    const [hojas, flota] = await Promise.all([
      excel.leerLibro(await archivo.arrayBuffer()),
      // Las matrículas de la flota: así se reconoce la hoja de cualquier aeronave (H-03).
      leerTodas((d, h) =>
        supabase.from('aeronaves').select('matricula').order('matricula').range(d, h),
      ),
    ])
    return leerArchivo(
      archivo.name,
      hojas,
      flota.map((a) => a.matricula),
    )
  } catch (error) {
    if (error instanceof excel.ErrorDeLectura) {
      throw new ErrorDeDatos('datos_invalidos', error.message, error)
    }
    throw error
  }
}

/** Todo lo que hay en la base para comparar con el archivo (solo lectura). */
export async function consultarCatalogos(archivo: ArchivoLeido): Promise<CatalogosDeImportacion> {
  const rango = rangoDeFechas(archivo)
  const [aeronaves, tripulantes, aeropuertos] = await Promise.all([
    leerTodas((d, h) => supabase.from('aeronaves').select('id, matricula').order('id').range(d, h)),
    leerTodas((d, h) => supabase.from('tripulantes').select('id, nombre').order('id').range(d, h)),
    leerTodas((d, h) =>
      supabase.from('aeropuertos').select('codigo_oaci').order('codigo_oaci').range(d, h),
    ),
  ])
  const hayVuelos = rango !== null && archivo.tipo !== 'programacion'
  const hayHoras = rango !== null && archivo.tipo === 'horas'
  const hayDias = rango !== null && archivo.tipo === 'programacion'
  const [vuelos, horas, dias] = await Promise.all([
    hayVuelos
      ? leerTodas((d, h) =>
          supabase
            .from('vuelos')
            .select(
              'aeronave_id, fecha, piloto_id, copiloto_id, numero_hoja, hora_encendido, origen, destino, tiempo_total_min, numero_vuelo_importado',
            )
            .gte('fecha', rango.desde)
            .lte('fecha', rango.hasta)
            .order('id')
            .range(d, h),
        )
      : [],
    hayHoras
      ? leerTodas((d, h) =>
          supabase
            .from('horas_importadas')
            .select('tripulante_id, fecha, minutos')
            .gte('fecha', rango.desde)
            .lte('fecha', rango.hasta)
            .order('id')
            .range(d, h),
        )
      : [],
    hayDias
      ? leerTodas((d, h) =>
          supabase
            .from('programacion_dias')
            .select('tripulante_id, fecha, estado_programado')
            .gte('fecha', rango.desde)
            .lte('fecha', rango.hasta)
            .order('id')
            .range(d, h),
        )
      : [],
  ])
  return {
    aeronaves,
    tripulantes,
    aeropuertos: aeropuertos.map((a) => a.codigo_oaci),
    vuelos: vuelos.map((v) => ({
      aeronaveId: v.aeronave_id,
      fecha: v.fecha,
      pilotoId: v.piloto_id,
      copilotoId: v.copiloto_id,
      numeroHoja: v.numero_hoja,
      horaEncendido: v.hora_encendido,
      origen: v.origen,
      destino: v.destino,
      tiempoTotalMin: v.tiempo_total_min,
      numeroVueloImportado: v.numero_vuelo_importado,
    })),
    horas: horas.map((h) => ({
      tripulanteId: h.tripulante_id,
      fecha: h.fecha,
      minutos: h.minutos,
    })),
    dias: dias.map((d) => ({
      tripulanteId: d.tripulante_id,
      fecha: d.fecha,
      estadoProgramado: d.estado_programado as EstadoProgramacion | null,
    })),
  }
}

/** Errores de las funciones de importación: los mensajes que escribió la base ya vienen en español. */
function errorDeImportacion(error: unknown): ErrorDeDatos {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown }
  if (['P0001', 'P0002', '22023'].includes(String(code)) && typeof message === 'string') {
    return new ErrorDeDatos('desconocido', message, error)
  }
  return aErrorDeDatos(error, {
    datos_invalidos: 'La base rechazó algunos datos del archivo. No se cargó nada.',
    duplicado: 'Algunos datos ya existen. No se cargó nada: vuelve a leer el archivo.',
    relacionado: 'Hay datos relacionados que impiden la operación. No se cambió nada.',
  })
}

/** Paso 3: carga todo en una sola transacción. Devuelve el id del registro de la importación. */
export async function importarLibro(carga: CargaDeImportacion): Promise<string> {
  const { data, error } = await supabase.rpc('importar_libro', { p: carga as unknown as Json })
  if (error) throw errorDeImportacion(error)
  return data
}

/** Deshace una importación (solo la última aplicada; la base lo exige). */
export async function deshacerImportacion(id: string): Promise<void> {
  const { error } = await supabase.rpc('deshacer_importacion', { p_id: id })
  if (error) throw errorDeImportacion(error)
}

const numeroDe = (valor: unknown): number => (typeof valor === 'number' ? valor : 0)
const objetoDe = (valor: unknown): Record<string, unknown> =>
  typeof valor === 'object' && valor !== null ? (valor as Record<string, unknown>) : {}

/** Registro de importaciones, de la más reciente a la más antigua, con el nombre de quien importó. */
export async function listarImportaciones(): Promise<Importacion[]> {
  const filas = await leerTodas((d, h) =>
    supabase
      .from('importaciones')
      .select(
        'id, archivo, tipo, estado, resumen, created_at, created_by, deshecha_en, deshecha_por',
      )
      .order('created_at', { ascending: false })
      .order('id')
      .range(d, h),
  )
  const usuarios = [
    ...new Set(filas.flatMap((f) => [f.created_by, f.deshecha_por]).filter((id) => id !== null)),
  ]
  const perfiles =
    usuarios.length === 0
      ? []
      : await leerTodas((d, h) =>
          supabase.from('perfiles').select('id, nombre').in('id', usuarios).order('id').range(d, h),
        )
  const nombres = new Map(perfiles.map((p) => [p.id, p.nombre]))
  const nombreDe = (id: string | null): string | null =>
    id === null ? null : (nombres.get(id) ?? null)
  return filas.map((f) => {
    const resumen = objetoDe(f.resumen)
    const creados = objetoDe(resumen.creados)
    return {
      id: f.id,
      archivo: f.archivo,
      tipo: f.tipo as Importacion['tipo'],
      estado: f.estado as Importacion['estado'],
      creadaEn: f.created_at,
      creadaPor: nombreDe(f.created_by),
      deshechaEn: f.deshecha_en,
      deshechaPor: nombreDe(f.deshecha_por),
      meses: Array.isArray(resumen.meses) ? resumen.meses.map(String) : [],
      creados: {
        tripulantes: numeroDe(creados.tripulantes),
        vuelos: numeroDe(creados.vuelos),
        horas: numeroDe(creados.horas),
        programacion: numeroDe(creados.programacion),
      },
    }
  })
}
