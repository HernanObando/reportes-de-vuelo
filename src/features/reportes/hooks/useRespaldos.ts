/**
 * Controlador de Dirección → Respaldos (Fase 8.1, ADR-0013; solo el admin): crear y descargar un
 * respaldo completo (se guarda también en el servidor), lista, descarga y borrado. No restaura.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { descargarArchivo } from '@/shared/utils/descargas'
import {
  borrarRespaldo,
  crearRespaldo,
  listarRespaldos,
  urlDeRespaldo,
} from '../services/respaldosService'
import type { Respaldo, ResultadoDeRespaldo } from '../types'

const CLAVE = ['reportes', 'respaldos'] as const
const TIPO_JSON = 'application/json'

export function useRespaldos() {
  return useQuery({ queryKey: CLAVE, queryFn: listarRespaldos })
}

/** Crea el respaldo y lo descarga; la lista se actualiza aunque no se haya podido guardar. */
export function useCrearRespaldo() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: async (nota: string | null): Promise<ResultadoDeRespaldo> => {
      const resultado = await crearRespaldo(nota, new Date())
      descargarArchivo(resultado.nombre, resultado.datos, TIPO_JSON)
      return resultado
    },
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVE }),
  })
}

/** URL temporal para descargar un respaldo guardado. */
export function useUrlDeRespaldo() {
  return useMutation({
    mutationFn: (respaldo: Pick<Respaldo, 'ruta' | 'fecha'>) => urlDeRespaldo(respaldo),
  })
}

export function useBorrarRespaldo() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (respaldo: Pick<Respaldo, 'id' | 'ruta'>) => borrarRespaldo(respaldo),
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVE }),
  })
}
