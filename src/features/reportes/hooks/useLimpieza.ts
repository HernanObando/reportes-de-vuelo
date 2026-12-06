/**
 * Controlador de Dirección → Limpieza (Fase 8.1, ADR-0013; solo el admin): archivos de Storage
 * sin fila y su borrado confirmado.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ObjetoDeStorage } from '@/domain/respaldos'
import { borrarHuerfanos, buscarHuerfanos } from '../services/limpiezaService'

const CLAVE = ['reportes', 'huerfanos'] as const

/** Se busca al abrir la pantalla y cada vez que se pide (nunca se reutiliza una lista vieja). */
export function useHuerfanos() {
  return useQuery({
    queryKey: CLAVE,
    queryFn: () => buscarHuerfanos(new Date()),
    gcTime: 0,
    staleTime: 0,
  })
}

export function useBorrarHuerfanos() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (elegidos: readonly ObjetoDeStorage[]) => borrarHuerfanos(elegidos),
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVE }),
  })
}
