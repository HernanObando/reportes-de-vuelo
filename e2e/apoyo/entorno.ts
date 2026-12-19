/**
 * Variables de la prueba E2E. La URL y la clave publicable de Supabase vienen de .env.local (las
 * mismas de la app) y las cuentas de prueba de .env.e2e.local (ver .env.e2e.example). Ningún valor
 * se imprime: si falta alguno, el error dice solo el NOMBRE de la variable.
 */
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
  /**
   * Segundo usuario director (opcional, Fase 9.3c): comprueba que un director no puede leer ni
   * usar la firma que subió otro. La prueba no puede crear ni borrar usuarios (haría falta la
   * service_role), así que esta cuenta la crea Darío a mano; si falta, esas pruebas se saltan.
   */
  segundoDirector: Cuenta | null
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
  // El segundo director es opcional, pero van las dos variables o ninguna.
  const opcionales = ['E2E_DIRECTOR2_EMAIL', 'E2E_DIRECTOR2_CLAVE']
  const puestas = opcionales.filter((n) => env[n]?.trim())
  if (puestas.length === 1) {
    const falta = opcionales.find((n) => !puestas.includes(n))
    throw new Error(`Falta la variable ${falta} (el segundo director lleva correo y clave).`)
  }
  return {
    supabaseUrl: env.VITE_SUPABASE_URL.trim(),
    supabaseClave: env.VITE_SUPABASE_PUBLISHABLE_KEY.trim(),
    cuentas: { piloto: cuenta('PILOTO'), director: cuenta('DIRECTOR'), admin: cuenta('ADMIN') },
    segundoDirector: puestas.length === 2 ? cuenta('DIRECTOR2') : null,
  }
}
