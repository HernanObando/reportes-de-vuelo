/**
 * Controlador de Aerocivil → Reportes (Fases 7.1 a 7.3): datos del año, vista previa del mes,
 * descarga de cada libro en Excel o en PDF, carta de estadística y archivo de los PDF del mes.
 * Las cuentas son las mismas funciones de src/domain que llenan el Excel, para que la vista
 * previa y el archivo coincidan. Cada PDF descargado se archiva (ADR-0012).
 */
import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  PARA_LA_AEROCIVIL,
  periodoDelMes,
  tipoDelLibroFirmado,
  type FormatoDeDocumentoFirmado,
} from '@/domain/firmaDirector'
import {
  filasDeControl,
  horasDePilotosDelMes,
  programacionDelMes,
  type FilaDeControl,
  type PilotoDeHoras,
  type PilotoDeProgramacion,
} from '@/domain/reportesAerocivil'
import { descargarArchivo, TIPO_PDF, TIPO_XLSX } from '@/shared/utils/descargas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  archivarPdfDelMes,
  consultarArchivoMensual,
  consultarCertificaciones,
  urlDeArchivo,
} from '../services/archivoService'
import {
  estadisticaDeLosDatos,
  generarCartaDeEstadistica,
  type FirmaDeCarta,
} from '../services/cartasService'
import { registrarDocumentoFirmado } from '../services/documentosFirmadosService'
import {
  consultarDatosDeReportes,
  generarArchivo,
  generarPdf,
  type FirmaDelReporte,
  type ResultadoDePdf,
} from '../services/reportesService'
import {
  TIPO_DE_ARCHIVO,
  type ArchivoGenerado,
  type DatosDeReportes,
  type LibroAerocivil,
  type LibroPdf,
  type ResultadoDeArchivo,
} from '../types'

export const CLAVES_AEROCIVIL = {
  datos: (anio: number) => ['aerocivil', 'reportes', anio] as const,
  archivoMensual: ['aerocivil', 'archivo', 'mensual'] as const,
  certificaciones: ['aerocivil', 'archivo', 'certificaciones'] as const,
  documentosFirmados: ['aerocivil', 'firmados'] as const,
  solicitudes: ['aerocivil', 'solicitudes'] as const,
}

/**
 * Registra un libro o la carta de estadística del mes firmados (Fase 9.3c). Va antes de entregar
 * el archivo: si no se puede registrar, el documento firmado no sale.
 */
async function registrarDelMes(
  libro: 'horas' | 'cumplida' | 'programada' | 'estadistica',
  formato: FormatoDeDocumentoFirmado,
  anioMes: string,
  nombreArchivo: string,
): Promise<void> {
  await registrarDocumentoFirmado({
    tipo: libro === 'estadistica' ? 'estadistica_mensual' : tipoDelLibroFirmado(libro),
    formato,
    paraQuien: PARA_LA_AEROCIVIL,
    ...periodoDelMes(anioMes),
    nombreArchivo,
  })
}

/**
 * Archiva el PDF ya descargado. Si falla, no se pierde el archivo (ya está en el equipo): se
 * devuelve el motivo para avisar.
 */
export async function archivarSinPerder(archivar: () => Promise<void>): Promise<string | null> {
  try {
    await archivar()
    return null
  } catch (error) {
    return `El PDF se descargó, pero no se pudo guardar en el archivo: ${mensajeDeError(error)}`
  }
}

/** Datos de los reportes del año del mes elegido. */
export function useDatosDeReportes(anio: number) {
  return useQuery({
    queryKey: CLAVES_AEROCIVIL.datos(anio),
    queryFn: () => consultarDatosDeReportes(anio),
  })
}

export interface VistaPrevia {
  /** Vuelos del mes, como van en CONTROL DE VUELOS. */
  vuelos: FilaDeControl[]
  /** Pilotos con horas en el mes, como van en HORAS. */
  horas: PilotoDeHoras[]
  /** Programación cumplida del mes, como va en PROGRAMACIÓN CUMPLIDA. */
  cumplida: PilotoDeProgramacion[]
}

/** Vista previa del mes "AAAA-MM" con los datos del año. */
export function useVistaPrevia(
  datos: DatosDeReportes | undefined,
  anioMes: string,
): VistaPrevia | null {
  return useMemo(() => {
    if (!datos) return null
    return {
      vuelos: filasDeControl(datos.vuelos, datos.aeronaves, datos.tripulantes, anioMes).filter(
        (f) => f.fecha.startsWith(`${anioMes}-`),
      ),
      horas: horasDePilotosDelMes(datos.pilotos, datos.vuelos, datos.importadas, anioMes),
      cumplida: programacionDelMes(
        datos.pilotos,
        datos.programacion,
        datos.vuelos,
        datos.importadas,
        anioMes,
        'cumplida',
      ),
    }
  }, [datos, anioMes])
}

interface PedidoDeDescarga {
  libro: LibroAerocivil
  anioMes: string
  datos: DatosDeReportes
  /** Firma del Director de operaciones (HORAS y PROGRAMACIÓN; Fase 9.3c). */
  firma?: FirmaDelReporte
}

/**
 * Genera el libro y lo descarga en el navegador. Devuelve el archivo (con sus avisos). Con
 * firma, primero lo registra en los documentos firmados.
 */
export function useDescargarReporte() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: async ({
      libro,
      anioMes,
      datos,
      firma,
    }: PedidoDeDescarga): Promise<ArchivoGenerado> => {
      const archivo = await generarArchivo(libro, anioMes, datos, new Date(), firma)
      if (firma && libro !== 'control') {
        await registrarDelMes(libro, 'excel', anioMes, archivo.nombre)
      }
      descargarArchivo(archivo.nombre, archivo.datos, TIPO_XLSX)
      return archivo
    },
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.documentosFirmados }),
  })
}

interface PedidoDePdf {
  libro: LibroPdf
  anioMes: string
  datos: DatosDeReportes
  /** Firma del Director de operaciones (HORAS y PROGRAMACIÓN CUMPLIDA; Fase 9.3c). */
  firma?: FirmaDelReporte
}

export type ResultadoDePdfArchivado =
  | (Extract<ResultadoDePdf, { tipo: 'archivo' }> & { errorAlArchivar: string | null })
  | Extract<ResultadoDePdf, { tipo: 'sin_datos' }>

/**
 * Genera el PDF del libro, lo descarga y lo archiva (reemplaza el del mismo mes y tipo). Si el
 * mes no tiene datos para ese PDF, no descarga nada y devuelve el mensaje para mostrar.
 *
 * El archivo de reportes guarda SIEMPRE la versión sin firma (decisión de Darío, 19-dic-2026,
 * ADR-0022): si el director descargó el PDF firmado, se genera otra vez sin firma para archivarlo.
 * La versión firmada solo la descarga el director y queda registrada en los documentos firmados.
 */
export function useDescargarPdf() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: async ({
      libro,
      anioMes,
      datos,
      firma,
    }: PedidoDePdf): Promise<ResultadoDePdfArchivado> => {
      const ahora = new Date()
      const resultado = await generarPdf(libro, anioMes, datos, ahora, firma)
      if (resultado.tipo === 'sin_datos') return resultado
      if (firma && libro !== 'control') {
        await registrarDelMes(libro, 'pdf', anioMes, resultado.archivo.nombre)
      }
      descargarArchivo(resultado.archivo.nombre, resultado.archivo.datos, TIPO_PDF)
      const errorAlArchivar = await archivarSinPerder(async () => {
        const sinFirma = firma ? await generarPdf(libro, anioMes, datos, ahora) : resultado
        if (sinFirma.tipo === 'sin_datos') return
        await archivarPdfDelMes(
          TIPO_DE_ARCHIVO[libro],
          anioMes,
          sinFirma.archivo,
          estadisticaDeLosDatos(datos, anioMes),
          ahora,
        )
      })
      return { ...resultado, errorAlArchivar }
    },
    onSettled: () => {
      void cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.archivoMensual })
      void cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.documentosFirmados })
    },
  })
}

interface PedidoDeCarta {
  anioMes: string
  datos: DatosDeReportes
  destinatario: string
  /** Firma del Director de operaciones (Fase 9.3c). */
  firma?: FirmaDeCarta
}

/**
 * Genera la carta de estadística del mes, la descarga y la archiva. Como los PDF del mes, se
 * archiva siempre sin firma (ADR-0022): si la descargada lleva la firma, se genera otra sin ella.
 */
export function useCartaDeEstadistica() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: async ({
      anioMes,
      datos,
      destinatario,
      firma,
    }: PedidoDeCarta): Promise<ResultadoDeArchivo> => {
      const ahora = new Date()
      const { estadistica, ...archivo } = await generarCartaDeEstadistica(
        anioMes,
        datos,
        destinatario,
        ahora,
        firma,
      )
      if (firma) await registrarDelMes('estadistica', 'pdf', anioMes, archivo.nombre)
      descargarArchivo(archivo.nombre, archivo.datos, TIPO_PDF)
      const errorAlArchivar = await archivarSinPerder(async () => {
        const sinFirma = firma
          ? await generarCartaDeEstadistica(anioMes, datos, destinatario, ahora)
          : { estadistica, ...archivo }
        const { estadistica: estadisticaArchivada, ...archivoSinFirma } = sinFirma
        await archivarPdfDelMes(
          TIPO_DE_ARCHIVO.estadistica,
          anioMes,
          archivoSinFirma,
          estadisticaArchivada,
          ahora,
        )
      })
      return { archivo, errorAlArchivar }
    },
    onSettled: () => {
      void cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.archivoMensual })
      void cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.documentosFirmados })
    },
  })
}

/** Meses archivados con sus PDF. */
export function useArchivoMensual() {
  return useQuery({ queryKey: CLAVES_AEROCIVIL.archivoMensual, queryFn: consultarArchivoMensual })
}

/** Certificaciones archivadas. */
export function useCertificacionesArchivadas() {
  return useQuery({
    queryKey: CLAVES_AEROCIVIL.certificaciones,
    queryFn: () => consultarCertificaciones(),
  })
}

/**
 * Certificaciones que el propio tripulante generó desde «Mis Datos». La clave cuelga de la de
 * certificaciones, así que generar una refresca la lista.
 */
export function useMisCertificaciones(tripulanteId: string) {
  return useQuery({
    queryKey: [...CLAVES_AEROCIVIL.certificaciones, 'propias', tripulanteId],
    queryFn: () => consultarCertificaciones(tripulanteId),
  })
}

/** URL temporal para ver (sin nombre) o descargar (con nombre) un archivo archivado. */
export function useUrlDeArchivo() {
  return useMutation({
    mutationFn: ({ ruta, nombreDescarga }: { ruta: string; nombreDescarga?: string }) =>
      urlDeArchivo(ruta, nombreDescarga),
  })
}
