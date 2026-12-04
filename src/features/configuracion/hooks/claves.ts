/** Claves de TanStack Query del módulo. Invalidar CLAVE_CONFIGURACION refresca todo el módulo. */
export const CLAVE_CONFIGURACION = ['configuracion'] as const

export const CLAVES = {
  compania: [...CLAVE_CONFIGURACION, 'compania'] as const,
}
