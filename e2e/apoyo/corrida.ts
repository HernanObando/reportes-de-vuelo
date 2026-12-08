/**
 * Registro local de la corrida E2E (archivo ignorado por git). Existe desde que la preparación
 * comprueba que el mes de trabajo está vacío hasta que el cierre deja todo limpio. Mientras existe,
 * todo lo del mes de trabajo es de la prueba y la limpieza lo puede borrar; sin él, la limpieza solo
 * borra lo que lleva marca.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { RAIZ } from './entorno.ts'

export const CARPETA_GENERADO = join(RAIZ, 'e2e', '.generado')
const ARCHIVO = join(CARPETA_GENERADO, 'corrida-en-curso.json')
export const ARCHIVO_CONSOLA = join(CARPETA_GENERADO, 'errores-de-consola.txt')

export function hayCorridaRegistrada(): boolean {
  return existsSync(ARCHIVO)
}

export function registrarCorrida(): void {
  mkdirSync(CARPETA_GENERADO, { recursive: true })
  writeFileSync(ARCHIVO, JSON.stringify({ inicio: new Date().toISOString() }, null, 2))
}

export function inicioDeLaCorrida(): string | null {
  if (!existsSync(ARCHIVO)) return null
  return (JSON.parse(readFileSync(ARCHIVO, 'utf8')) as { inicio: string }).inicio
}

export function cerrarCorrida(): void {
  rmSync(ARCHIVO, { force: true })
}
