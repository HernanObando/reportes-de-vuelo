/** Tipo MIME de un libro de Excel (.xlsx). */
export const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Tipo MIME de un PDF. */
export const TIPO_PDF = 'application/pdf'

/**
 * Descarga un archivo generado en el navegador con el mecanismo estándar: un enlace con el
 * atributo download sobre una URL de objeto (Blob), que se libera después del clic.
 */
export function descargarArchivo(nombre: string, datos: Uint8Array, tipo: string): void {
  const copia = new Uint8Array(datos.byteLength)
  copia.set(datos)
  const url = URL.createObjectURL(new Blob([copia], { type: tipo }))
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.style.display = 'none'
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  // Se libera en el siguiente ciclo: algunos navegadores leen la URL después del clic.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
