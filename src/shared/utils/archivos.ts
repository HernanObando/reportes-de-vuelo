/**
 * Archivos que la app deja subir (decisión de Darío, Fase 3.2): PDF, JPG o PNG de máximo
 * 10 MB. Los buckets de archivos tienen las mismas restricciones como segunda barrera
 * (migración 20261204155131_restricciones_buckets.sql). Está en shared porque lo usan los
 * services (validación antes de subir) y los componentes (selector y ayuda).
 */

/** Tipos MIME permitidos: los mismos de allowed_mime_types en los buckets. JPG = image/jpeg. */
export const TIPOS_DE_ARCHIVO_PERMITIDOS = ['application/pdf', 'image/jpeg', 'image/png'] as const

/** Valor del atributo accept del selector de archivos. */
export const ACEPTA_ARCHIVOS = TIPOS_DE_ARCHIVO_PERMITIDOS.join(',')

/** 10 MB = 10 × 1024 × 1024 bytes: el file_size_limit de los buckets. */
export const TAMANO_MAXIMO_ARCHIVO_BYTES = 10 * 1024 * 1024

export const MENSAJE_TIPO_NO_PERMITIDO = 'Solo se aceptan archivos PDF, JPG o PNG.'
export const MENSAJE_ARCHIVO_GRANDE = 'El archivo supera el límite de 10 MB.'

/** Ayuda bajo el selector de archivos. */
export const AYUDA_ARCHIVOS = 'PDF, JPG o PNG. Máximo 10 MB por archivo.'

/** Por qué no se puede subir un archivo, o null si se puede. */
export type ProblemaDeArchivo = 'tipo' | 'tamano'

export function problemaDeArchivo(archivo: Pick<File, 'type' | 'size'>): ProblemaDeArchivo | null {
  if (!(TIPOS_DE_ARCHIVO_PERMITIDOS as readonly string[]).includes(archivo.type)) return 'tipo'
  if (archivo.size > TAMANO_MAXIMO_ARCHIVO_BYTES) return 'tamano'
  return null
}
