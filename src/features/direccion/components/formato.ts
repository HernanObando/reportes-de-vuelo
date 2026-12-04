// Ayudas de presentación de la lista de aeropuertos (sin reglas de negocio).
import { coincideTexto } from '@/shared/utils/busqueda'
import type { Aeropuerto } from '../types'

/** true si el código o la descripción contienen el texto buscado (vacío: todos). */
export function coincideBusqueda(
  aeropuerto: Pick<Aeropuerto, 'codigoOaci' | 'descripcion'>,
  texto: string,
): boolean {
  return coincideTexto(texto, aeropuerto.codigoOaci, aeropuerto.descripcion)
}
