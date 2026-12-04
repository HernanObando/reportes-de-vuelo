/** Mensaje para mostrar de un error capturado (los services ya lo traen en español). */
export function mensajeDeError(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : 'Ocurrió un error inesperado. Inténtalo de nuevo.'
}
