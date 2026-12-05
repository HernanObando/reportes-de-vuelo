/**
 * Reportes Aerocivil en Excel (Fase 7.1, ADR-0010): lee de la base lo que necesitan los tres
 * libros, descarga la plantilla de la compañía (src/assets/plantillas) y la llena con
 * src/lib/excel. Las reglas (qué vuelos, horas, fatiga, programación cumplida) están en
 * src/domain/reportesAerocivil.ts. La seguridad la pone la base (RLS): el director y el
 * admin leen todo. Cada función lanza ErrorDeDatos en español.
 */
import { supabase } from '@/lib/supabase'
import { aErrorDeDatos, ErrorDeDatos } from '@/lib/errores'
import type { ResultadoLibro } from '@/lib/excel'
import type { EstadoProgramacion } from '@/domain/programacion'
import {
  aeronavesDelControl,
  filasDeControl,
  mesesDeHoras,
  mesesDeProgramacion,
  momentoDeGeneracion,
  nombreDeArchivo,
  serialDeFecha,
} from '@/domain/reportesAerocivil'
import urlControl from '@/assets/plantillas/control-vuelos.xlsx?url'
import urlHoras from '@/assets/plantillas/horas-pilotos.xlsx?url'
import urlProgramacion from '@/assets/plantillas/programacion-pilotos.xlsx?url'
import {
  CARGOS_DE_PILOTO,
  TAMANO_PAGINA_API,
  type ArchivoGenerado,
  type DatosDeReportes,
  type LibroAerocivil,
} from '../types'

const URL_PLANTILLA: Record<LibroAerocivil, string> = {
  control: urlControl,
  horas: urlHoras,
  programada: urlProgramacion,
  cumplida: urlProgramacion,
}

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

const COLUMNAS_COMPANIA =
  'codigo_control_vuelos, revision_control_vuelos, fecha_revision_control_vuelos, codigo_horas, revision_horas, fecha_revision_horas, codigo_programacion, revision_programacion, fecha_revision_programacion'

const COLUMNAS_VUELO =
  'fecha, numero_hoja, aeronave_id, origen, destino, hora_encendido, hora_apagado, hora_despegue, hora_aterrizaje, tiempo_total_min, tiempo_vuelo_min, piloto_id, copiloto_id, operador, observaciones'

interface FilaVuelo {
  fecha: string
  numero_hoja: string | null
  aeronave_id: string
  origen: string
  destino: string
  hora_encendido: string | null
  hora_apagado: string | null
  hora_despegue: string | null
  hora_aterrizaje: string | null
  tiempo_total_min: number
  tiempo_vuelo_min: number
  piloto_id: string
  copiloto_id: string | null
  operador: string | null
  observaciones: string | null
}

/** Todo lo que necesitan los reportes del año (vuelos e importadas desde noviembre anterior). */
export async function consultarDatosDeReportes(anio: number): Promise<DatosDeReportes> {
  const desde = `${anio - 1}-11-01`
  const hasta = `${anio}-12-31`
  const [compania, aeronaves, tripulantes, vuelos, importadas, programacion] = await Promise.all([
    supabase.from('compania').select(COLUMNAS_COMPANIA).maybeSingle(),
    supabase.from('aeronaves').select('id, matricula, modelo, activa').order('matricula'),
    supabase.from('tripulantes_directorio').select('id, nombre, cargo').order('nombre'),
    leerTodas<FilaVuelo>((primera, ultima) =>
      supabase
        .from('vuelos')
        .select(COLUMNAS_VUELO)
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
    leerTodas<{
      tripulante_id: string
      fecha: string
      estado_programado: string | null
      estado_cumplido: string | null
    }>((primera, ultima) =>
      supabase
        .from('programacion_dias')
        .select('tripulante_id, fecha, estado_programado, estado_cumplido')
        .gte('fecha', `${anio}-01-01`)
        .lte('fecha', hasta)
        .order('fecha')
        .order('id')
        .range(primera, ultima),
    ),
  ])
  for (const r of [compania, aeronaves, tripulantes]) if (r.error) throw aErrorDeDatos(r.error)
  const c = compania.data
  if (!c) {
    throw new ErrorDeDatos(
      'no_encontrado',
      'Falta la configuración de la compañía (códigos de las plantillas): complétala en Configuración.',
    )
  }
  const todos = (tripulantes.data ?? []).flatMap((t) =>
    t.id && t.nombre ? [{ id: t.id, nombre: t.nombre, cargo: t.cargo ?? '' }] : [],
  )
  return {
    anio,
    encabezados: {
      control: {
        codigo: c.codigo_control_vuelos,
        revision: c.revision_control_vuelos,
        fechaRevision: c.fecha_revision_control_vuelos,
      },
      horas: {
        codigo: c.codigo_horas,
        revision: c.revision_horas,
        fechaRevision: c.fecha_revision_horas,
      },
      programacion: {
        codigo: c.codigo_programacion,
        revision: c.revision_programacion,
        fechaRevision: c.fecha_revision_programacion,
      },
    },
    aeronaves: aeronaves.data ?? [],
    tripulantes: todos.map(({ id, nombre }) => ({ id, nombre })),
    pilotos: todos
      .filter((t) => CARGOS_DE_PILOTO.includes(t.cargo))
      .map(({ id, nombre }) => ({ id, nombre })),
    vuelos: vuelos.map((v) => ({
      fecha: v.fecha,
      numeroHoja: v.numero_hoja,
      aeronaveId: v.aeronave_id,
      origen: v.origen,
      destino: v.destino,
      horaEncendido: v.hora_encendido,
      horaApagado: v.hora_apagado,
      horaDespegue: v.hora_despegue,
      horaAterrizaje: v.hora_aterrizaje,
      tiempoTotalMin: v.tiempo_total_min,
      tiempoVueloMin: v.tiempo_vuelo_min,
      pilotoId: v.piloto_id,
      copilotoId: v.copiloto_id,
      operador: v.operador,
      observaciones: v.observaciones,
    })),
    importadas: importadas.map((h) => ({
      tripulanteId: h.tripulante_id,
      fecha: h.fecha,
      minutos: h.minutos,
    })),
    programacion: programacion.map((d) => ({
      tripulanteId: d.tripulante_id,
      fecha: d.fecha,
      estadoProgramado: d.estado_programado as EstadoProgramacion | null,
      estadoCumplido: d.estado_cumplido as EstadoProgramacion | null,
    })),
  }
}

/** Descarga la plantilla del libro (archivo del propio sitio). */
async function descargarPlantilla(libro: LibroAerocivil): Promise<ArrayBuffer> {
  let respuesta: Response
  try {
    respuesta = await fetch(URL_PLANTILLA[libro])
  } catch {
    throw new ErrorDeDatos(
      'sin_conexion',
      'No se pudo descargar la plantilla. Revisa la conexión e inténtalo de nuevo.',
    )
  }
  if (!respuesta.ok)
    throw new ErrorDeDatos('no_encontrado', 'No se pudo descargar la plantilla del reporte.')
  return respuesta.arrayBuffer()
}

/**
 * Genera el libro del mes "AAAA-MM" con los datos del año. `ahora` es el momento de
 * generación (fecha del encabezado de CONTROL y del DASHBOARD).
 */
export async function generarArchivo(
  libro: LibroAerocivil,
  anioMes: string,
  datos: DatosDeReportes,
  ahora: Date,
): Promise<ArchivoGenerado> {
  const plantilla = await descargarPlantilla(libro)
  // Bajo demanda: JSZip y los generadores no van en la carga inicial de la app.
  const excel = await import('@/lib/excel')
  let resultado: ResultadoLibro
  try {
    if (libro === 'control') {
      const momento = momentoDeGeneracion(ahora)
      const filas = filasDeControl(datos.vuelos, datos.aeronaves, datos.tripulantes, anioMes)
      resultado = await excel.generarLibroControl(plantilla, {
        encabezado: datos.encabezados.control,
        filas,
        aeronaves: aeronavesDelControl(datos.aeronaves, filas),
        generadoSerial: serialDeFecha(momento.fecha),
        generadoTexto: momento.texto,
      })
    } else if (libro === 'horas') {
      resultado = await excel.generarLibroHoras(plantilla, {
        encabezado: datos.encabezados.horas,
        meses: mesesDeHoras(datos.pilotos, datos.vuelos, datos.importadas, anioMes),
      })
    } else {
      resultado = await excel.generarLibroProgramacion(plantilla, {
        encabezado: datos.encabezados.programacion,
        variante: libro,
        meses: mesesDeProgramacion(
          datos.pilotos,
          datos.programacion,
          datos.vuelos,
          datos.importadas,
          datos.anio,
          libro,
        ),
      })
    }
  } catch (error) {
    if (error instanceof excel.ErrorDePlantilla) {
      throw new ErrorDeDatos(
        'datos_invalidos',
        `La plantilla del reporte no tiene el formato esperado: ${error.message}`,
      )
    }
    throw error
  }
  return {
    nombre: nombreDeArchivo(libro, anioMes),
    datos: resultado.datos,
    avisos: resultado.avisos,
  }
}
