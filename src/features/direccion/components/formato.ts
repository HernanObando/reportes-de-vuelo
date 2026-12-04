// Ayudas de presentación de la lista de aeropuertos (sin reglas de negocio).
import type { Aeropuerto } from '../types'

/** Minúsculas y sin tildes, para buscar "bogota" y encontrar "Bogotá". */
function paraBuscar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** true si el código o la descripción contienen el texto buscado (vacío: todos). */
export function coincideBusqueda(
  aeropuerto: Pick<Aeropuerto, 'codigoOaci' | 'descripcion'>,
  texto: string,
): boolean {
  const buscado = paraBuscar(texto)
  if (buscado === '') return true
  return (
    paraBuscar(aeropuerto.codigoOaci).includes(buscado) ||
    paraBuscar(aeropuerto.descripcion).includes(buscado)
  )
}
