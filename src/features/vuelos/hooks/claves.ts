/** Claves de TanStack Query del módulo. Invalidar CLAVE_VUELOS refresca todo el módulo. */
export const CLAVE_VUELOS = ['vuelos'] as const

export const CLAVES = {
  directorio: [...CLAVE_VUELOS, 'directorio-tripulacion'] as const,
}
