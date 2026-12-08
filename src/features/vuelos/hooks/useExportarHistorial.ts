import { useMutation } from '@tanstack/react-query'
import type { FiltroVuelos } from '@/domain/historialVuelos'
import type { ArchivoDeExportacion, TextosDelHistorial } from '@/domain/exportacionHistorial'
import { descargarArchivo, TIPO_XLSX } from '@/shared/utils/descargas'
import { generarExcelDelHistorial } from '../services/exportarHistorialService'
import type { VueloGuardado } from '../types'

interface Peticion {
  archivo: ArchivoDeExportacion
  filtro: FiltroVuelos
  textos: TextosDelHistorial<VueloGuardado>
}

/** Genera y descarga el Excel de la lista de vuelos con los filtros elegidos. */
export function useExportarHistorial() {
  return useMutation({
    mutationFn: ({ archivo, filtro, textos }: Peticion) =>
      generarExcelDelHistorial(archivo, filtro, textos, new Date()),
    onSuccess: ({ nombre, datos }) => descargarArchivo(nombre, datos, TIPO_XLSX),
  })
}
