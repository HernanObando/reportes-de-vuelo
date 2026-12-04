/** Claves de TanStack Query del módulo. Invalidar CLAVE_DIRECCION refresca todo el módulo. */
export const CLAVE_DIRECCION = ['direccion'] as const

export const CLAVES = {
  aeropuertos: [...CLAVE_DIRECCION, 'aeropuertos'] as const,
}
