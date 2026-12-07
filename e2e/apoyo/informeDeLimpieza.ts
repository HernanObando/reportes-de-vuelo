/** Texto legible del resultado de la limpieza y de la comprobación de restos. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ResumenLimpieza } from './baseDeDatos.ts'
import { RAIZ } from './entorno.ts'

export const CARPETA_INFORME = join(RAIZ, 'informe-e2e')

export function textoDeLimpieza(
  titulo: string,
  resumen: ResumenLimpieza,
  restos: Record<string, number> | null,
): string {
  const lineas = [`== ${titulo} ==`]
  const borrado = Object.entries(resumen.borrado).filter(([, n]) => n > 0)
  lineas.push(
    borrado.length === 0
      ? 'No había nada que borrar.'
      : `Borrado: ${borrado.map(([que, n]) => `${que}: ${n}`).join(' · ')}`,
  )
  if (resumen.protegido.length > 0) {
    lineas.push(`NO se borró (lista de protección): ${resumen.protegido.join('; ')}`)
  }
  if (resumen.archivosSinBorrar.length > 0) {
    lineas.push(`Archivos que no se pudieron borrar: ${resumen.archivosSinBorrar.join('; ')}`)
  }
  if (restos) {
    const quedan = Object.entries(restos).filter(([, n]) => n > 0)
    lineas.push(
      quedan.length === 0
        ? 'Comprobación: no quedó ningún dato de la prueba.'
        : `ATENCIÓN, quedan datos de la prueba: ${quedan.map(([q, n]) => `${q}: ${n}`).join(' · ')}`,
    )
  }
  return lineas.join('\n')
}

/** Guarda el texto en informe-e2e/limpieza.txt (se reemplaza en cada corrida). */
export function guardarTextoDeLimpieza(texto: string, agregar = false): void {
  mkdirSync(CARPETA_INFORME, { recursive: true })
  const ruta = join(CARPETA_INFORME, 'limpieza.txt')
  writeFileSync(ruta, `${texto}\n`, { flag: agregar ? 'a' : 'w' })
}
