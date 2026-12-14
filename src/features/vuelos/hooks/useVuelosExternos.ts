import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  actualizarVueloExterno,
  eliminarVueloExterno,
  listarVuelosExternos,
  registrarVueloExterno,
  urlDeSoporteDeVueloExterno,
} from '../services/vuelosExternosService'
import type { DatosVueloExterno, VueloExterno } from '../types'
import { CLAVE_VUELOS, CLAVES } from './claves'

/** Vuelos externos que el rol puede ver (RLS). */
export function useVuelosExternos() {
  return useQuery({ queryKey: CLAVES.externos, queryFn: listarVuelosExternos })
}

/**
 * Tras un cambio se refresca todo el módulo de vuelos: la lista y, en Horas, la bitácora, el
 * panel, el control, las alertas y los indicadores, cuyas claves empiezan por la de vuelos (los
 * vuelos externos cuentan en las horas y la fatiga del tripulante).
 */
function useRefrescar() {
  const cliente = useQueryClient()
  return () => cliente.invalidateQueries({ queryKey: CLAVE_VUELOS })
}

export function useRegistrarVueloExterno() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: ({ datos, soporte }: { datos: DatosVueloExterno; soporte: File | null }) =>
      registrarVueloExterno(datos, soporte),
    // También si falla: el vuelo pudo quedar guardado sin soporte.
    onSettled: refrescar,
  })
}

export function useActualizarVueloExterno() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: ({
      vuelo,
      datos,
      soporte,
    }: {
      vuelo: VueloExterno
      datos: DatosVueloExterno
      soporte: File | null
    }) => actualizarVueloExterno(vuelo, datos, soporte),
    onSettled: refrescar,
  })
}

export function useEliminarVueloExterno() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: (vuelo: VueloExterno) => eliminarVueloExterno(vuelo),
    onSuccess: refrescar,
  })
}

/** URL temporal (60 s) de un soporte, para verlo o descargarlo. */
export function useUrlDeSoporteDeVueloExterno() {
  return useMutation({
    mutationFn: ({ ruta, nombreDescarga }: { ruta: string; nombreDescarga?: string }) =>
      urlDeSoporteDeVueloExterno(ruta, nombreDescarga),
  })
}
