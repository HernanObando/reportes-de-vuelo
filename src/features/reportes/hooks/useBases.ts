/**
 * Controlador de Aerocivil → Bases de datos (Fase 8.1, ADR-0013): las seis tablas en solo lectura
 * y la exportación de todo a un libro de Excel (una hoja por tabla).
 */
import { useMutation, useQuery } from '@tanstack/react-query'
import type { TablaDeDatos } from '@/domain/exportacion'
import { descargarArchivo, TIPO_XLSX } from '@/shared/utils/descargas'
import { consultarBases, generarLibroDeBases } from '../services/basesService'

/** Las tablas se vuelven a leer cada vez que se abre la pantalla (son datos vivos). */
export function useBases() {
  return useQuery({
    queryKey: ['reportes', 'bases'],
    queryFn: consultarBases,
    gcTime: 0,
  })
}

/** Genera el libro con las tablas dadas y lo descarga. Devuelve el nombre del archivo. */
export function useExportarBases() {
  return useMutation({
    mutationFn: async (tablas: readonly TablaDeDatos[]): Promise<string> => {
      const { nombre, datos } = await generarLibroDeBases(tablas, new Date())
      descargarArchivo(nombre, datos, TIPO_XLSX)
      return nombre
    },
  })
}
