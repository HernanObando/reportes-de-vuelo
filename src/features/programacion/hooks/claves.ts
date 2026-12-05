import { CLAVE_VUELOS } from '@/features/vuelos'

/**
 * La cumplida depende de los vuelos: la clave empieza por la del módulo de vuelos para que
 * registrar, editar o eliminar un vuelo refresque también la programación.
 */
export const CLAVES = {
  mes: (anioMes: string) => [...CLAVE_VUELOS, 'programacion', anioMes] as const,
}
