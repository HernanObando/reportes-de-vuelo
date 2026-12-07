/**
 * Controlador de Aerocivil → Reportes (Fases 7.1 a 7.3): datos del año, vista previa del mes,
 * descarga de cada libro en Excel o en PDF, carta de estadística y archivo de los PDF del mes.
 * Las cuentas son las mismas funciones de src/domain que llenan el Excel, para que la vista
 * previa y el archivo coincidan. Cada PDF descargado se archiva (ADR-0012).
 */
import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
import { estadisticaDeLosDatos, generarCartaDeEstadistica } from '../services/cartasService'
import {
  consultarDatosDeReportes,
  generarArchivo,
  generarPdf,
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
}

/** Genera el libro y lo descarga en el navegador. Devuelve el archivo (con sus avisos). */
export function useDescargarReporte() {
  return useMutation({
    mutationFn: async ({ libro, anioMes, datos }: PedidoDeDescarga): Promise<ArchivoGenerado> => {
      const archivo = await generarArchivo(libro, anioMes, datos, new Date())
      descargarArchivo(archivo.nombre, archivo.datos, TIPO_XLSX)
      return archivo
    },
  })
}

interface PedidoDePdf {
  libro: LibroPdf
  anioMes: string
  datos: DatosDeReportes
}

export type ResultadoDePdfArchivado =
  | (Extract<ResultadoDePdf, { tipo: 'archivo' }> & { errorAlArchivar: string | null })
  | Extract<ResultadoDePdf, { tipo: 'sin_datos' }>

/**
 * Genera el PDF del libro, lo descarga y lo archiva (reemplaza el del mismo mes y tipo). Si el
 * mes no tiene datos para ese PDF, no descarga nada y devuelve el mensaje para mostrar.
 */
export function useDescargarPdf() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: async ({
      libro,
      anioMes,
      datos,
    }: PedidoDePdf): Promise<ResultadoDePdfArchivado> => {
      const ahora = new Date()
      const resultado = await generarPdf(libro, anioMes, datos, ahora)
      if (resultado.tipo === 'sin_datos') return resultado
      descargarArchivo(resultado.archivo.nombre, resultado.archivo.datos, TIPO_PDF)
      const errorAlArchivar = await archivarSinPerder(() =>
        archivarPdfDelMes(
          TIPO_DE_ARCHIVO[libro],
          anioMes,
          resultado.archivo,
          estadisticaDeLosDatos(datos, anioMes),
          ahora,
        ),
      )
      return { ...resultado, errorAlArchivar }
    },
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.archivoMensual }),
  })
}

interface PedidoDeCarta {
  anioMes: string
  datos: DatosDeReportes
  destinatario: string
}

/** Genera la carta de estadística del mes, la descarga y la archiva. */
export function useCartaDeEstadistica() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: async ({
      anioMes,
      datos,
      destinatario,
    }: PedidoDeCarta): Promise<ResultadoDeArchivo> => {
      const ahora = new Date()
      const { estadistica, ...archivo } = await generarCartaDeEstadistica(
        anioMes,
        datos,
        destinatario,
        ahora,
      )
      descargarArchivo(archivo.nombre, archivo.datos, TIPO_PDF)
      const errorAlArchivar = await archivarSinPerder(() =>
        archivarPdfDelMes(TIPO_DE_ARCHIVO.estadistica, anioMes, archivo, estadistica, ahora),
      )
      return { archivo, errorAlArchivar }
    },
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVES_AEROCIVIL.archivoMensual }),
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
