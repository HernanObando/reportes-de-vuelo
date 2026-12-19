/**
 * Reportes Aerocivil en Excel (Fase 7.1, ADR-0010) y en PDF (Fase 7.2, ADR-0011): lee de la
 * base lo que necesitan los tres libros, descarga la plantilla de la compañía
 * (src/assets/plantillas) y la llena con src/lib/excel; el PDF dibuja ese libro con src/lib/pdf. Las reglas (qué vuelos, horas, fatiga, programación cumplida) están en
 * src/domain/reportesAerocivil.ts. La seguridad la pone la base (RLS): el director y el
 * admin leen todo. Cada función lanza ErrorDeDatos en español.
 */
import { TIPOS_VUELO } from '@/features/vuelos'
import { supabase } from '@/lib/supabase'
import { aErrorDeDatos, ErrorDeDatos } from '@/lib/errores'
import type { FirmaParaLibro, HojaDeAeronave, ResultadoLibro } from '@/lib/excel'
import type { FormatoPagina, FuentesPdf, TrabajoDeHoja } from '@/lib/pdf'
import { referenciaDe } from '@/domain/referenciaHoraria'
import type { EstadoProgramacion } from '@/domain/programacion'
import {
  aeronavesDelControl,
  filasDeControl,
  HOJAS_DE_HORAS,
  HOJAS_DE_PROGRAMACION,
  hojasDelMesParaPdf,
  mensajeSinDatosPdf,
  mesesDeHoras,
  mesesDeProgramacion,
  momentoDeGeneracion,
  nombreDeArchivo,
  serialDeFecha,
  tituloDelPdf,
  type LibroPdf,
} from '@/domain/reportesAerocivil'
import urlControl from '@/assets/plantillas/control-vuelos.xlsx?url'
import urlHoras from '@/assets/plantillas/horas-pilotos.xlsx?url'
import urlProgramacion from '@/assets/plantillas/programacion-pilotos.xlsx?url'
import urlCarlitoNormal from '@/assets/fuentes/Carlito-Regular.ttf?url'
import urlCarlitoNegrita from '@/assets/fuentes/Carlito-Bold.ttf?url'
import urlCarlitoCursiva from '@/assets/fuentes/Carlito-Italic.ttf?url'
import urlCarlitoNegritaCursiva from '@/assets/fuentes/Carlito-BoldItalic.ttf?url'
import {
  CARGOS_DE_PILOTO,
  TAMANO_PAGINA_API,
  type ArchivoGenerado,
  type DatosDeReportes,
  type LibroAerocivil,
} from '../types'
import { descargarLetras } from './letras'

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
  'nombre, direccion, web, ciudad, director_operaciones, destinatario_estadistica, codigo_control_vuelos, revision_control_vuelos, fecha_revision_control_vuelos, codigo_horas, revision_horas, fecha_revision_horas, codigo_programacion, revision_programacion, fecha_revision_programacion'

const COLUMNAS_VUELO =
  'fecha, numero_hoja, aeronave_id, origen, destino, hora_encendido, hora_apagado, hora_despegue, hora_aterrizaje, referencia_horaria, tiempo_total_min, tiempo_vuelo_min, tiempo_visual_min, tiempo_instrumentos_min, tipo_vuelo, tipo_vuelo_otro, piloto_id, copiloto_id, operador, observaciones'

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
  referencia_horaria: string
  tiempo_total_min: number
  tiempo_vuelo_min: number
  tiempo_visual_min: number | null
  tiempo_instrumentos_min: number | null
  tipo_vuelo: string | null
  tipo_vuelo_otro: string | null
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
      referenciaHoraria: referenciaDe(v.referencia_horaria),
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
    compania: {
      nombre: c.nombre ?? '',
      direccion: c.direccion ?? '',
      web: c.web ?? '',
      ciudad: c.ciudad ?? '',
      directorOperaciones: c.director_operaciones ?? '',
      destinatarioEstadistica: c.destinatario_estadistica,
    },
    vuelosParaEstadistica: vuelos.map((v) => ({
      fecha: v.fecha,
      aeronaveId: v.aeronave_id,
      pilotoId: v.piloto_id,
      copilotoId: v.copiloto_id,
      tiempoTotalMin: v.tiempo_total_min,
      tiempoVueloMin: v.tiempo_vuelo_min,
      tiempoVisualMin: v.tiempo_visual_min,
      tiempoInstrumentosMin: v.tiempo_instrumentos_min,
      tipoVuelo: etiquetaDeTipoDeVuelo(v.tipo_vuelo),
    })),
  }
}

/** Etiqueta del tipo de vuelo para la estadística ("Ferry"…); sin tipo: null. */
function etiquetaDeTipoDeVuelo(tipo: string | null): string | null {
  if (!tipo) return null
  return TIPOS_VUELO.find((t) => t.valor === tipo)?.etiqueta ?? tipo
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

type ModuloExcel = typeof import('@/lib/excel')

/**
 * Firma del Director de operaciones para HORAS y PROGRAMACIÓN (Fase 9.3c): PNG procesado y su
 * tamaño; el nombre sale de Configuración. El libro de control no lleva firma.
 */
export interface FirmaDelReporte {
  png: Uint8Array
  ancho: number
  alto: number
}

function firmaParaLibro(datos: DatosDeReportes, firma: FirmaDelReporte): FirmaParaLibro {
  const nombre = datos.compania.directorOperaciones.trim()
  if (!nombre) {
    throw new ErrorDeDatos(
      'datos_invalidos',
      'Escribe tu nombre en Configuración antes de firmar: va debajo de la firma.',
    )
  }
  return { ...firma, nombre }
}

/** Libro generado con lo que necesita el PDF: hojas de aeronave (CONTROL) o pilotos del mes. */
interface LibroGenerado {
  resultado: ResultadoLibro
  hojasDeAeronaves: HojaDeAeronave[]
  pilotosDelMes: number
}

async function generarLibro(
  excel: ModuloExcel,
  libro: LibroAerocivil,
  anioMes: string,
  datos: DatosDeReportes,
  ahora: Date,
  firmaDelReporte?: FirmaDelReporte,
): Promise<LibroGenerado> {
  const firma =
    firmaDelReporte && libro !== 'control'
      ? { anioMes, firma: firmaParaLibro(datos, firmaDelReporte) }
      : undefined
  const plantilla = await descargarPlantilla(libro)
  const indiceMes = Number(anioMes.slice(5, 7)) - 1
  try {
    if (libro === 'control') {
      const momento = momentoDeGeneracion(ahora)
      const filas = filasDeControl(datos.vuelos, datos.aeronaves, datos.tripulantes, anioMes)
      const resultado = await excel.generarLibroControl(plantilla, {
        encabezado: datos.encabezados.control,
        filas,
        aeronaves: aeronavesDelControl(datos.aeronaves, filas),
        generadoSerial: serialDeFecha(momento.fecha),
        generadoTexto: momento.texto,
      })
      return { resultado, hojasDeAeronaves: resultado.hojasDeAeronaves, pilotosDelMes: 0 }
    }
    if (libro === 'horas') {
      const meses = mesesDeHoras(datos.pilotos, datos.vuelos, datos.importadas, anioMes)
      const resultado = await excel.generarLibroHoras(plantilla, {
        encabezado: datos.encabezados.horas,
        meses,
        firma,
      })
      return { resultado, hojasDeAeronaves: [], pilotosDelMes: meses[indiceMes].pilotos.length }
    }
    const meses = mesesDeProgramacion(
      datos.pilotos,
      datos.programacion,
      datos.vuelos,
      datos.importadas,
      datos.anio,
      libro,
    )
    const resultado = await excel.generarLibroProgramacion(plantilla, {
      encabezado: datos.encabezados.programacion,
      variante: libro,
      meses,
      firma,
    })
    return { resultado, hojasDeAeronaves: [], pilotosDelMes: meses[indiceMes].pilotos.length }
  } catch (error) {
    if (error instanceof excel.ErrorDePlantilla) {
      throw new ErrorDeDatos(
        'datos_invalidos',
        `La plantilla del reporte no tiene el formato esperado: ${error.message}`,
      )
    }
    throw error
  }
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
  firma?: FirmaDelReporte,
): Promise<ArchivoGenerado> {
  // Bajo demanda: JSZip y los generadores no van en la carga inicial de la app.
  const excel = await import('@/lib/excel')
  const { resultado } = await generarLibro(excel, libro, anioMes, datos, ahora, firma)
  return {
    nombre: nombreDeArchivo(libro, anioMes),
    datos: resultado.datos,
    avisos: resultado.avisos,
  }
}

// --- PDF (Fase 7.2, ADR-0011) -------------------------------------------------------------

const URL_FUENTES = {
  normal: urlCarlitoNormal,
  negrita: urlCarlitoNegrita,
  cursiva: urlCarlitoCursiva,
  negritaCursiva: urlCarlitoNegritaCursiva,
} as const

/** Descarga la letra Carlito (archivos del propio sitio) una vez por sesión. */
const descargarFuentes = (): Promise<FuentesPdf> => descargarLetras(URL_FUENTES)

/** PDF listo para descargar, o el motivo por el que no se generó (no hay datos). */
export type ResultadoDePdf =
  { tipo: 'archivo'; archivo: ArchivoGenerado } | { tipo: 'sin_datos'; mensaje: string }

/**
 * PDF del mes "AAAA-MM", idéntico al libro de Excel (se genera el libro y se dibujan sus hojas):
 * - control: una sección por hoja de aeronave con vuelos de enero al mes, en A3 horizontal,
 *   con el encabezado de la hoja (filas 1–11) repetido en cada página;
 * - horas: la hoja del mes (filas 1–30) y sus hojas extra, en carta horizontal;
 * - cumplida: la hoja del mes y sus hojas extra, en carta horizontal.
 */
export async function generarPdf(
  libro: LibroPdf,
  anioMes: string,
  datos: DatosDeReportes,
  ahora: Date,
  firma?: FirmaDelReporte,
): Promise<ResultadoDePdf> {
  const sinDatos = { tipo: 'sin_datos', mensaje: mensajeSinDatosPdf(libro, anioMes) } as const
  const [excel, pdf] = await Promise.all([import('@/lib/excel'), import('@/lib/pdf')])
  const generado = await generarLibro(excel, libro, anioMes, datos, ahora, firma)
  const indiceMes = Number(anioMes.slice(5, 7)) - 1
  let trabajos: TrabajoDeHoja[]
  let pagina: FormatoPagina
  if (libro === 'control') {
    trabajos = generado.hojasDeAeronaves
      .filter((h) => h.vuelos > 0)
      .map((h) => ({
        hoja: h.hoja,
        ultimaFila: excel.FILA_ENCABEZADO_AERONAVE + h.vuelos,
        ultimaColumna: excel.COLUMNAS_DE_VUELOS,
        filasDeEncabezado: excel.FILA_ENCABEZADO_AERONAVE,
      }))
    pagina = pdf.A3_HORIZONTAL
  } else if (libro === 'horas') {
    trabajos = hojasDelMesParaPdf(HOJAS_DE_HORAS[indiceMes], generado.pilotosDelMes).map(
      (hoja) => ({ hoja, ultimaFila: excel.ULTIMA_FILA_DEL_REPORTE }),
    )
    pagina = pdf.CARTA_HORIZONTAL
  } else {
    trabajos = hojasDelMesParaPdf(HOJAS_DE_PROGRAMACION[indiceMes], generado.pilotosDelMes).map(
      (hoja) => ({ hoja }),
    )
    pagina = pdf.CARTA_HORIZONTAL
  }
  const hayDatos = libro === 'control' ? trabajos.length > 0 : generado.pilotosDelMes > 0
  if (!hayDatos) return sinDatos

  const fuentes = await descargarFuentes()
  let resultado: Awaited<ReturnType<typeof pdf.generarPdfDeLibro>>
  try {
    resultado = await pdf.generarPdfDeLibro(generado.resultado.datos, trabajos, {
      pagina,
      fuentes,
      titulo: tituloDelPdf(libro, anioMes),
    })
  } catch (error) {
    if (error instanceof excel.ErrorDePlantilla) {
      throw new ErrorDeDatos('datos_invalidos', `No se pudo armar el PDF: ${error.message}`)
    }
    throw error
  }
  return {
    tipo: 'archivo',
    archivo: {
      nombre: nombreDeArchivo(libro, anioMes, 'pdf'),
      datos: resultado.datos,
      avisos: [...generado.resultado.avisos, ...resultado.avisos],
    },
  }
}
