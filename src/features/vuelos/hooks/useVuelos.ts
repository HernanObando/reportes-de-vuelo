import { useQuery } from '@tanstack/react-query'
import {
  consultarHorasPrevias,
  listarAdjuntosDeVuelo,
  listarArchivadosDeVuelo,
  listarVuelos,
  obtenerVuelo,
} from '../services/vuelosService'
import { CLAVES } from './claves'

/** Vuelos de un mes ("AAAA-MM") o de todos (null). La base filtra por rol (RLS). */
export function useVuelos(mes: string | null) {
  return useQuery({ queryKey: CLAVES.lista(mes), queryFn: () => listarVuelos(mes) })
}

/** Documentos de un vuelo. */
export function useAdjuntosDeVuelo(vueloId: string) {
  return useQuery({
    queryKey: CLAVES.adjuntos(vueloId),
    queryFn: () => listarAdjuntosDeVuelo(vueloId),
  })
}

/** Documentos del vuelo archivados fuera de la app (Fase 9.2d). */
export function useArchivadosDeVuelo(vueloId: string) {
  return useQuery({
    queryKey: CLAVES.archivados(vueloId),
    queryFn: () => listarArchivadosDeVuelo(vueloId),
  })
}

/**
 * Horas ya registradas de los tripulantes (para la nota ámbar del formulario, sin diálogo).
 * Solo consulta cuando hay fecha y al menos un tripulante.
 */
export function useHorasPrevias(fecha: string, tripulantes: readonly string[]) {
  return useQuery({
    queryKey: CLAVES.horasPrevias(fecha, tripulantes),
    queryFn: () => consultarHorasPrevias(fecha, tripulantes),
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(fecha) && tripulantes.length > 0,
  })
}

/** Un vuelo por id (null si no existe o no se puede ver). */
export function useVuelo(vueloId: string) {
  return useQuery({ queryKey: CLAVES.uno(vueloId), queryFn: () => obtenerVuelo(vueloId) })
}
