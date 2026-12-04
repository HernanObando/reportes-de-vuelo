import { useQuery } from '@tanstack/react-query'
import { ventanaDeHoras } from '@/domain/panelHoras'
import { consultarDatosDeHoras } from '../services/horasService'
import { CLAVES } from './claves'

/**
 * Vuelos y horas importadas de la ventana que necesita la fecha de referencia (año o
 * trimestre, el que empiece antes, hasta fin de año). Cambiar el día dentro de la misma
 * ventana no vuelve a consultar: la clave depende de la ventana, no del día.
 */
export function useDatosDeHoras(referencia: string | null) {
  const ventana = referencia ? ventanaDeHoras(referencia) : null
  return useQuery({
    queryKey: CLAVES.datos(ventana?.desde ?? '', ventana?.hasta ?? ''),
    queryFn: () => consultarDatosDeHoras(ventana?.desde ?? '', ventana?.hasta ?? ''),
    enabled: ventana !== null,
  })
}
