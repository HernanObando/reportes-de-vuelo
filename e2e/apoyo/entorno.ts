/**
 * Variables de la prueba E2E. La URL y la clave publicable de Supabase vienen de .env.local (las
 * mismas de la app) y las cuentas de prueba de .env.e2e.local (ver .env.e2e.example). Ningún valor
 * se imprime: si falta alguno, el error dice solo el NOMBRE de la variable.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnv } from 'vite'

export type Rol = 'piloto' | 'director' | 'admin'
export const ROLES: readonly Rol[] = ['piloto', 'director', 'admin']

export interface Cuenta {
  correo: string
  clave: string
}

export interface Entorno {
  supabaseUrl: string
  supabaseClave: string
  cuentas: Record<Rol, Cuenta>
}

/** Carpeta raíz del proyecto (la prueba se ejecuta desde ahí con npm run e2e). */
export const RAIZ = resolve(process.cwd())

export function leerEntorno(): Entorno {
  // Modo «e2e»: carga .env, .env.local, .env.e2e y .env.e2e.local (solo las claves con estos prefijos).
  const env = loadEnv('e2e', RAIZ, ['VITE_SUPABASE_', 'E2E_'])
  const nombres = [
    'VITE_SUPABASE_URL',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'E2E_PILOTO_EMAIL',
    'E2E_PILOTO_CLAVE',
    'E2E_DIRECTOR_EMAIL',
    'E2E_DIRECTOR_CLAVE',
    'E2E_ADMIN_EMAIL',
    'E2E_ADMIN_CLAVE',
  ]
  const faltan = nombres.filter((n) => !env[n]?.trim())
  if (faltan.length > 0) {
    throw new Error(
      `Faltan variables para la prueba E2E: ${faltan.join(', ')}. ` +
        'La URL y la clave publicable van en .env.local; las cuentas de prueba en .env.e2e.local ' +
        '(copia .env.e2e.example y complétalo).',
    )
  }
  const cuenta = (prefijo: string): Cuenta => ({
    correo: env[`E2E_${prefijo}_EMAIL`].trim(),
    clave: env[`E2E_${prefijo}_CLAVE`],
  })
  return {
    supabaseUrl: env.VITE_SUPABASE_URL.trim(),
    supabaseClave: env.VITE_SUPABASE_PUBLISHABLE_KEY.trim(),
    cuentas: { piloto: cuenta('PILOTO'), director: cuenta('DIRECTOR'), admin: cuenta('ADMIN') },
  }
}

/**
 * Prueba de retención de documentos (Fase 9.2d, ADR-0018): solo corre con E2E_RETENCION=1 (en el
 * entorno o en .env.e2e.local). Necesita la migración de retención aplicada, que todavía no está en
 * la base real.
 */
export function retencionActivada(): boolean {
  return loadEnv('e2e', RAIZ, ['E2E_']).E2E_RETENCION?.trim() === '1'
}

/**
 * Motivo por el que la prueba de retención NO puede correr contra esta base, o null si puede. Nunca
 * corre contra la base real: la del proyecto enlazado con la CLI de Supabase
 * (supabase/.temp/project-ref). Se acepta una base local (localhost o 127.0.0.1) o, si el proyecto
 * enlazado se conoce, cualquier URL que no sea la suya. Si no se puede saber, no corre.
 */
export function motivoParaNoProbarRetencion(entorno: Entorno): string | null {
  const url = entorno.supabaseUrl
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(url)) return null
  const archivo = resolve(RAIZ, 'supabase', '.temp', 'project-ref')
  const enlazado = existsSync(archivo) ? readFileSync(archivo, 'utf8').trim() : ''
  if (enlazado === '') {
    return 'No se puede comprobar que la base no es la real (no hay proyecto enlazado con la CLI).'
  }
  if (url.includes(enlazado)) {
    return 'VITE_SUPABASE_URL es la base real (el proyecto enlazado con la CLI): la prueba de retención no corre ahí.'
  }
  return null
}
