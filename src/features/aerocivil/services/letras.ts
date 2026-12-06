/**
 * Descarga de las letras de los PDF (archivos .ttf del propio sitio, src/assets/fuentes): una
 * vez por sesión cada archivo. Las usan los libros en PDF (Carlito, Fase 7.2) y las cartas
 * (Carlito y Liberation Sans, Fase 7.3).
 */
import { ErrorDeDatos } from '@/lib/errores'

const descargas = new Map<string, Promise<Uint8Array>>()

function descargar(url: string): Promise<Uint8Array> {
  let promesa = descargas.get(url)
  if (!promesa) {
    promesa = (async () => {
      let respuesta: Response
      try {
        respuesta = await fetch(url)
      } catch {
        throw new ErrorDeDatos(
          'sin_conexion',
          'No se pudo descargar la letra del PDF. Revisa la conexión e inténtalo de nuevo.',
        )
      }
      if (!respuesta.ok) {
        throw new ErrorDeDatos('no_encontrado', 'No se pudo descargar la letra del PDF.')
      }
      return new Uint8Array(await respuesta.arrayBuffer())
    })()
    descargas.set(url, promesa)
    // Si falla, el siguiente intento vuelve a descargar.
    promesa.catch(() => descargas.delete(url))
  }
  return promesa
}

/** Descarga los archivos de letra pedidos (clave → URL) y los devuelve con las mismas claves. */
export async function descargarLetras<K extends string>(
  urls: Record<K, string>,
): Promise<Record<K, Uint8Array>> {
  const claves = Object.keys(urls) as K[]
  const archivos = await Promise.all(claves.map((clave) => descargar(urls[clave])))
  return Object.fromEntries(claves.map((clave, i) => [clave, archivos[i]])) as Record<K, Uint8Array>
}
