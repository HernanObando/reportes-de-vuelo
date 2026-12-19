/**
 * Cartas de la Dirección de Operaciones en PDF (Fase 7.3, ADR-0012): certificación de horas de
 * un piloto o copiloto y estadística mensual de operaciones. Los cálculos y los textos son de
 * src/domain/cartas.ts; el dibujo, de src/lib/pdf/carta.ts. Lanzan ErrorDeDatos en español.
 */
import {
  cartaDeCertificacion,
  cartaDeEstadistica,
  errorDelPeriodo,
  estadisticaDelMes,
  horasPorAeronave,
  nombreDeArchivoDeCertificacion,
  nombreDeArchivoDeEstadistica,
  type AeronaveDeLaCarta,
  type CargoCertificado,
  type CompaniaDeLaCarta,
  type ContenidoDeCarta,
  type EstadisticaDelMes,
  type VueloCertificado,
} from '@/domain/cartas'
import { fechaEnBogota } from '@/domain/tiempos'
import { aErrorDeDatos, ErrorDeDatos } from '@/lib/errores'
import type { FuentesCarta } from '@/lib/pdf'
import { supabase } from '@/lib/supabase'
import urlCarlitoNormal from '@/assets/fuentes/Carlito-Regular.ttf?url'
import urlCarlitoNegrita from '@/assets/fuentes/Carlito-Bold.ttf?url'
import urlLiberationNormal from '@/assets/fuentes/LiberationSans-Regular.ttf?url'
import urlLiberationNegrita from '@/assets/fuentes/LiberationSans-Bold.ttf?url'
import {
  CARGOS_DE_PILOTO,
  TAMANO_PAGINA_API,
  type ArchivoGenerado,
  type DatosDeReportes,
  type PedidoDeCertificacion,
  type TripulanteCertificable,
} from '../types'
import { descargarLetras } from './letras'

const URL_LETRAS_CARTA: Record<keyof FuentesCarta, string> = {
  cuerpo: urlCarlitoNormal,
  cuerpoNegrita: urlCarlitoNegrita,
  firma: urlLiberationNormal,
  firmaNegrita: urlLiberationNegrita,
}

/** Firma del Director de operaciones para una carta (Fase 9.3c): PNG procesado y su tamaño. */
export interface FirmaDeCarta {
  png: Uint8Array
  ancho: number
  alto: number
}

async function pdfDeCarta(
  contenido: ContenidoDeCarta,
  titulo: string,
  autor: string,
  firma?: FirmaDeCarta,
) {
  const [pdf, fuentes] = await Promise.all([import('@/lib/pdf'), descargarLetras(URL_LETRAS_CARTA)])
  const { datos } = await pdf.generarPdfDeCarta(contenido, {
    fuentes,
    titulo,
    autor: autor || undefined,
    firma,
  })
  return datos
}

/** Sin nombre del director la firma quedaría sin nombre debajo: se pide escribirlo primero. */
function exigirNombreParaFirmar(compania: CompaniaDeLaCarta, firma?: FirmaDeCarta): void {
  if (firma && !compania.directorOperaciones.trim()) {
    throw new ErrorDeDatos(
      'datos_invalidos',
      'Escribe tu nombre en Configuración antes de firmar: va debajo de la firma.',
    )
  }
}

// --- Certificación de horas -----------------------------------------------------------------

/** Pilotos y copilotos (activos e inactivos) con su documento y sus licencias, por nombre. */
export async function consultarTripulantesCertificables(): Promise<TripulanteCertificable[]> {
  const [tripulantes, licencias] = await Promise.all([
    supabase
      .from('tripulantes')
      .select('id, nombre, cargo, documento_identidad, activo')
      .in('cargo', [...CARGOS_DE_PILOTO])
      .order('nombre'),
    supabase.from('tripulante_licencias').select('tripulante_id, tipo, numero').order('created_at'),
  ])
  if (tripulantes.error) throw aErrorDeDatos(tripulantes.error)
  if (licencias.error) throw aErrorDeDatos(licencias.error)
  return (tripulantes.data ?? []).map((t) => ({
    id: t.id,
    nombre: t.nombre,
    cargo: t.cargo as CargoCertificado,
    documento: t.documento_identidad,
    activo: t.activo,
    licencias: (licencias.data ?? [])
      .filter((l) => l.tripulante_id === t.id)
      .map(({ tipo, numero }) => ({ tipo, numero })),
  }))
}

async function leerCompania(): Promise<
  CompaniaDeLaCarta & { destinatarioEstadistica: string | null }
> {
  const { data, error } = await supabase
    .from('compania')
    .select('nombre, direccion, web, ciudad, director_operaciones, destinatario_estadistica')
    .maybeSingle()
  if (error) throw aErrorDeDatos(error)
  if (!data) {
    throw new ErrorDeDatos(
      'no_encontrado',
      'Falta la configuración de la compañía: complétala en Configuración.',
    )
  }
  return {
    nombre: data.nombre,
    direccion: data.direccion ?? '',
    web: data.web ?? '',
    ciudad: data.ciudad ?? '',
    directorOperaciones: data.director_operaciones ?? '',
    destinatarioEstadistica: data.destinatario_estadistica,
  }
}

/** Vuelos del periodo en los que el tripulante fue piloto o copiloto (con su aeronave). */
async function vuelosDelTripulante(
  tripulanteId: string,
  desde: string,
  hasta: string,
): Promise<VueloCertificado[]> {
  const leer = async (columna: 'piloto_id' | 'copiloto_id') => {
    const filas: {
      fecha: string
      aeronave_id: string
      piloto_id: string
      copiloto_id: string | null
      tiempo_total_min: number
    }[] = []
    for (let primera = 0; ; primera += TAMANO_PAGINA_API) {
      const { data, error } = await supabase
        .from('vuelos')
        .select('id, fecha, aeronave_id, piloto_id, copiloto_id, tiempo_total_min')
        .eq(columna, tripulanteId)
        .gte('fecha', desde)
        .lte('fecha', hasta)
        .order('fecha')
        .order('id')
        .range(primera, primera + TAMANO_PAGINA_API - 1)
      if (error) throw aErrorDeDatos(error)
      const pagina = data ?? []
      filas.push(...pagina)
      if (pagina.length < TAMANO_PAGINA_API) return filas
    }
  }
  const [comoPiloto, comoCopiloto] = await Promise.all([leer('piloto_id'), leer('copiloto_id')])
  return [...comoPiloto, ...comoCopiloto].map((v) => ({
    fecha: v.fecha,
    aeronaveId: v.aeronave_id,
    pilotoId: v.piloto_id,
    copilotoId: v.copiloto_id,
    tiempoTotalMin: v.tiempo_total_min,
  }))
}

/** Matrícula y modelo de las aeronaves (activas e inactivas), por id. */
async function leerAeronaves(): Promise<Map<string, AeronaveDeLaCarta>> {
  const { data, error } = await supabase.from('aeronaves').select('id, matricula, modelo')
  if (error) throw aErrorDeDatos(error)
  return new Map((data ?? []).map((a) => [a.id, { matricula: a.matricula, modelo: a.modelo }]))
}

/**
 * Certificación de horas del tripulante en el periodo: horas voladas por aeronave (tiempo total,
 * como piloto o copiloto). `ahora` da la fecha de expedición (hoy en Colombia).
 */
export async function generarCertificacion(
  pedido: PedidoDeCertificacion,
  tripulantes: readonly TripulanteCertificable[],
  ahora: Date,
  opciones: { solicitadaPorTripulante?: boolean; firma?: FirmaDeCarta } = {},
): Promise<ArchivoGenerado> {
  const problema = errorDelPeriodo(pedido)
  if (problema) throw new ErrorDeDatos('datos_invalidos', problema)
  const tripulante = tripulantes.find((t) => t.id === pedido.tripulanteId)
  if (!tripulante) throw new ErrorDeDatos('datos_invalidos', 'Elige el piloto o copiloto.')
  const [compania, vuelos, aeronaves] = await Promise.all([
    leerCompania(),
    vuelosDelTripulante(tripulante.id, pedido.desde, pedido.hasta),
    leerAeronaves(),
  ])
  exigirNombreParaFirmar(compania, opciones.firma)
  const hoy = fechaEnBogota(ahora)
  const contenido = cartaDeCertificacion(
    compania,
    {
      nombre: tripulante.nombre,
      documento: tripulante.documento,
      licencias: tripulante.licencias,
      desde: pedido.desde,
      hasta: pedido.hasta,
    },
    horasPorAeronave(vuelos, tripulante.id, pedido, aeronaves),
    {
      hoy,
      destinatario: pedido.destinatario,
      solicitadaPorTripulante: opciones.solicitadaPorTripulante,
    },
  )
  const nombre = nombreDeArchivoDeCertificacion(tripulante.nombre, pedido)
  const datos = await pdfDeCarta(contenido, contenido.asunto, compania.nombre, opciones.firma)
  return { nombre, datos, avisos: [] }
}

// --- Estadística del mes ----------------------------------------------------------------------

/** Estadística del mes "AAAA-MM" con los datos del año (también es la foto del archivo). */
export function estadisticaDeLosDatos(datos: DatosDeReportes, anioMes: string): EstadisticaDelMes {
  return estadisticaDelMes(datos.vuelosParaEstadistica, anioMes, {
    aeronaves: new Map(datos.aeronaves.map((a) => [a.id, a.matricula])),
    tripulantes: new Map(datos.tripulantes.map((t) => [t.id, t.nombre])),
  })
}

/** Carta de estadística del mes. `destinatario` vacío: el de Configuración o el de la Aerocivil. */
export async function generarCartaDeEstadistica(
  anioMes: string,
  datos: DatosDeReportes,
  destinatario: string,
  ahora: Date,
  firma?: FirmaDeCarta,
): Promise<ArchivoGenerado & { estadistica: EstadisticaDelMes }> {
  exigirNombreParaFirmar(datos.compania, firma)
  const estadistica = estadisticaDeLosDatos(datos, anioMes)
  const contenido = cartaDeEstadistica(datos.compania, estadistica, {
    hoy: fechaEnBogota(ahora),
    destinatario: destinatario.trim() || datos.compania.destinatarioEstadistica,
  })
  return {
    nombre: nombreDeArchivoDeEstadistica(anioMes),
    datos: await pdfDeCarta(contenido, contenido.asunto, datos.compania.nombre, firma),
    avisos: [],
    estadistica,
  }
}
