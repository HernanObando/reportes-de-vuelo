import { useMutation } from '@tanstack/react-query'
import type { FiltroVuelos } from '@/domain/historialVuelos'
import type { TextosDelHistorial } from '@/domain/exportacionHistorial'
import { descargarArchivo, TIPO_XLSX } from '@/shared/utils/descargas'
import { generarExcelDelHistorial } from '../services/exportarHistorialService'
import type { VueloGuardado } from '../types'

interface Peticion {
  filtro: FiltroVuelos
  textos: TextosDelHistorial<VueloGuardado>
}

/** Genera y descarga el Excel del historial con los filtros elegidos. */
export function useExportarHistorial() {
  return useMutation({
    mutationFn: ({ filtro, textos }: Peticion) =>
      generarExcelDelHistorial(filtro, textos, new Date()),
    onSuccess: ({ nombre, datos }) => descargarArchivo(nombre, datos, TIPO_XLSX),
  })
}
