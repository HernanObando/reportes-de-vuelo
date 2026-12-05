/**
 * Controlador de Aerocivil → Reportes (Fases 7.1 y 7.2): datos del año, vista previa del mes y
 * descarga de cada libro en Excel o en PDF. Las cuentas son las mismas funciones de src/domain que llenan el
 * Excel, para que la vista previa y el archivo coincidan.
 */
import { useMemo } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  filasDeControl,
  horasDePilotosDelMes,
  programacionDelMes,
  type FilaDeControl,
  type PilotoDeHoras,
  type PilotoDeProgramacion,
} from '@/domain/reportesAerocivil'
import { descargarArchivo, TIPO_PDF, TIPO_XLSX } from '@/shared/utils/descargas'
import {
  consultarDatosDeReportes,
  generarArchivo,
  generarPdf,
  type ResultadoDePdf,
} from '../services/reportesService'
import type { ArchivoGenerado, DatosDeReportes, LibroAerocivil, LibroPdf } from '../types'

export const CLAVES_AEROCIVIL = {
  datos: (anio: number) => ['aerocivil', 'reportes', anio] as const,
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

/**
 * Genera el PDF del libro y lo descarga. Si el mes no tiene datos para ese PDF, no descarga
 * nada y devuelve el mensaje para mostrar.
 */
export function useDescargarPdf() {
  return useMutation({
    mutationFn: async ({ libro, anioMes, datos }: PedidoDePdf): Promise<ResultadoDePdf> => {
      const resultado = await generarPdf(libro, anioMes, datos, new Date())
      if (resultado.tipo === 'archivo') {
        descargarArchivo(resultado.archivo.nombre, resultado.archivo.datos, TIPO_PDF)
      }
      return resultado
    },
  })
}
