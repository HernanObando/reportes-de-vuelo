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

/** Descripción con la que la base crea los aeropuertos escritos en un vuelo (asegurar_aeropuerto). */
export const SIN_DESCRIPCION = 'Sin descripción'

/** true si el aeropuerto se creó al registrar un vuelo y aún no tiene nombre. */
export function estaSinDescripcion(aeropuerto: Pick<Aeropuerto, 'descripcion'>): boolean {
  return aeropuerto.descripcion.trim() === SIN_DESCRIPCION
}
