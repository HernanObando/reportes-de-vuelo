// Búsqueda de texto en listas (aeropuertos, etc.): sin importar mayúsculas ni tildes.

/** Minúsculas y sin tildes, para buscar "bogota" y encontrar "Bogotá". */
export function normalizarParaBuscar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** true si alguno de los campos contiene el texto buscado (texto vacío: todos coinciden). */
export function coincideTexto(buscado: string, ...campos: readonly string[]): boolean {
  const q = normalizarParaBuscar(buscado)
  if (q === '') return true
  return campos.some((campo) => normalizarParaBuscar(campo).includes(q))
}
