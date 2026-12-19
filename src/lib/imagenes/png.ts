/**
 * Tamaño de una imagen PNG leído de su cabecera (IHDR), sin decodificarla: lo necesitan las
 * cartas y los libros para conservar la proporción de la firma (Fase 9.3c).
 */
const FIRMA_PNG = [137, 80, 78, 71, 13, 10, 26, 10]

/** Ancho y alto en píxeles del PNG, o null si los bytes no son un PNG. */
export function tamanoDePng(bytes: Uint8Array): { ancho: number; alto: number } | null {
  if (bytes.length < 24 || FIRMA_PNG.some((b, i) => bytes[i] !== b)) return null
  if (String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') return null
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const ancho = vista.getUint32(16)
  const alto = vista.getUint32(20)
  return ancho > 0 && alto > 0 ? { ancho, alto } : null
}
