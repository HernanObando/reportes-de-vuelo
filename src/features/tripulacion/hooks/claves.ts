/** Claves de TanStack Query del módulo. Invalidar CLAVE_TRIPULACION refresca todo el módulo. */
export const CLAVE_TRIPULACION = ['tripulacion'] as const

export const CLAVES = {
  tripulantes: [...CLAVE_TRIPULACION, 'tripulantes'] as const,
  usuarioVinculado: (tripulanteId: string) =>
    [...CLAVE_TRIPULACION, 'usuario-vinculado', tripulanteId] as const,
  horasPrevias: (tripulanteId: string) =>
    [...CLAVE_TRIPULACION, 'horas-previas', tripulanteId] as const,
}
