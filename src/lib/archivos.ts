/** Largo máximo del nombre de archivo dentro de la ruta de Storage. */
const LARGO_MAXIMO = 100

/**
 * Nombre de archivo seguro para la ruta de Storage: sin tildes ni espacios y solo con
 * letras, números, punto, guion y guion bajo. El nombre original se guarda aparte en
 * adjuntos.nombre_archivo.
 */
export function nombreDeArchivoSeguro(nombre: string): string {
  const limpio = nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
  if (limpio === '') return 'archivo'
  if (limpio.length <= LARGO_MAXIMO) return limpio
  // Conserva la extensión al recortar.
  const punto = limpio.lastIndexOf('.')
  const extension = punto > 0 && limpio.length - punto <= 10 ? limpio.slice(punto) : ''
  return limpio.slice(0, LARGO_MAXIMO - extension.length) + extension
}
