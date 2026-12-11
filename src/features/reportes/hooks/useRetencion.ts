/**
 * Controlador de la alerta de retención de documentos (Fase 9.2d, ADR-0018; director y admin): meses
 * que cumplieron 12 meses y sus tres acciones. Después de cada acción se vuelven a leer la
 * alerta y la lista de Documentos.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { descargarArchivo } from '@/shared/utils/descargas'
import {
  archivarMes,
  consultarRetencion,
  descargarCopia,
  mantenerPorAhora,
} from '../services/retencionService'
import type { MesParaArchivar } from '../types'

const CLAVE = ['reportes', 'retencion'] as const

/** Tipo MIME de un ZIP. */
const TIPO_ZIP = 'application/zip'

/** `activo` en false (el piloto) no consulta nada: la alerta es del director y del admin. */
export function useRetencion(hoy: string, usuarioId: string | null, activo: boolean) {
  return useQuery({
    queryKey: [...CLAVE, hoy, usuarioId],
    queryFn: () => consultarRetencion(hoy, usuarioId ?? ''),
    enabled: activo && usuarioId !== null,
  })
}

function useAlTerminar() {
  const cliente = useQueryClient()
  return () =>
    Promise.all([
      cliente.invalidateQueries({ queryKey: CLAVE }),
      cliente.invalidateQueries({ queryKey: ['reportes', 'documentos'] }),
    ])
}

/** Arma el ZIP, lo registra como paquete y lo descarga en el navegador. */
export function useDescargarCopia() {
  const alTerminar = useAlTerminar()
  return useMutation({
    mutationFn: async (mes: MesParaArchivar) => {
      const copia = await descargarCopia(mes)
      descargarArchivo(copia.nombreArchivo, copia.datos, TIPO_ZIP)
      return copia
    },
    onSettled: alTerminar,
  })
}

export function useArchivarMes() {
  const alTerminar = useAlTerminar()
  return useMutation({
    mutationFn: (paqueteId: string) => archivarMes(paqueteId),
    onSettled: alTerminar,
  })
}

export function useMantenerPorAhora() {
  const alTerminar = useAlTerminar()
  return useMutation({
    mutationFn: (p: { mes: string; hoy: string }) => mantenerPorAhora(p.mes, p.hoy),
    onSettled: alTerminar,
  })
}
