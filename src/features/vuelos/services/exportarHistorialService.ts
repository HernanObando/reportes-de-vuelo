import {
  nombreDeArchivoDelHistorial,
  tablaDelHistorial,
  type ArchivoDeExportacion,
  type TextosDelHistorial,
} from '@/domain/exportacionHistorial'
import { filtrarVuelos, type FiltroVuelos } from '@/domain/historialVuelos'
import { fechaEnBogota } from '@/domain/tiempos'
import type { VueloGuardado } from '../types'
import { listarTodosLosVuelos } from './vuelosService'

/**
 * Excel del historial: lee todos los vuelos (no solo los que caben en una consulta), aplica los
 * mismos filtros de la pantalla y carga src/lib/excel bajo demanda. Qué vuelos se leen lo decide
 * la base (RLS): el piloto solo obtiene los suyos.
 */
export async function generarExcelDelHistorial(
  archivo: ArchivoDeExportacion,
  filtro: FiltroVuelos,
  textos: TextosDelHistorial<VueloGuardado>,
  ahora: Date,
): Promise<{ nombre: string; datos: Uint8Array }> {
  const vuelos = filtrarVuelos(
    await listarTodosLosVuelos(filtro.mes === '' ? null : filtro.mes),
    filtro,
  )
  const { generarLibroDeTablas } = await import('@/lib/excel')
  return {
    nombre: nombreDeArchivoDelHistorial(archivo, filtro.mes, fechaEnBogota(ahora)),
    datos: await generarLibroDeTablas([tablaDelHistorial(vuelos, textos)]),
  }
}
