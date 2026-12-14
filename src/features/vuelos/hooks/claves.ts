/** Claves de TanStack Query del módulo. Invalidar CLAVE_VUELOS refresca todo el módulo. */
export const CLAVE_VUELOS = ['vuelos'] as const

export const CLAVES = {
  directorio: [...CLAVE_VUELOS, 'directorio-tripulacion'] as const,
  lista: (mes: string | null) => [...CLAVE_VUELOS, 'lista', mes ?? 'todos'] as const,
  uno: (vueloId: string) => [...CLAVE_VUELOS, 'uno', vueloId] as const,
  adjuntos: (vueloId: string) => [...CLAVE_VUELOS, 'adjuntos', vueloId] as const,
  simulador: [...CLAVE_VUELOS, 'simulador'] as const,
  externos: [...CLAVE_VUELOS, 'externos'] as const,
  horasPrevias: (fecha: string, tripulantes: readonly string[]) =>
    [...CLAVE_VUELOS, 'horas-previas', fecha, ...tripulantes] as const,
}
