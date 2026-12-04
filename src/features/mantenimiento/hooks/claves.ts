/** Claves de TanStack Query del módulo. Invalidar CLAVE_MANTENIMIENTO refresca todo el módulo. */
export const CLAVE_MANTENIMIENTO = ['mantenimiento'] as const

export const CLAVES = {
  aeronaves: [...CLAVE_MANTENIMIENTO, 'aeronaves'] as const,
  servicios: (aeronaveId: string) => [...CLAVE_MANTENIMIENTO, 'servicios', aeronaveId] as const,
}
