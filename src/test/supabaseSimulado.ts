// Cliente de Supabase simulado para las pruebas: nunca se conecta a la base real.
// Uso en un archivo de prueba:
//   vi.mock('@/lib/supabase', async () => ({
//     supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
//   }))
import { vi } from 'vitest'
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js'

interface SesionSimulada {
  user: { id: string; email: string }
}

interface PerfilSimulado {
  id: string
  nombre: string | null
  rol: string | null
  tripulante_id: string | null
  activo: boolean
}

type Escuchador = (evento: string, sesion: SesionSimulada | null) => void

export const USUARIOS_PRUEBA = {
  piloto: { id: 'u-piloto', correo: 'prueba.piloto@example.com', nombre: 'Prueba Piloto' },
  director: { id: 'u-director', correo: 'prueba.director@example.com', nombre: 'Prueba Director' },
  admin: { id: 'u-admin', correo: 'prueba.admin@example.com', nombre: 'Prueba Admin' },
} as const

export type RolPrueba = keyof typeof USUARIOS_PRUEBA

const estado = {
  sesion: null as SesionSimulada | null,
  perfiles: new Map<string, PerfilSimulado>(),
  cuentas: new Map<string, { id: string; contrasena: string }>(),
  errorInicioSesion: null as unknown,
  escuchadores: [] as Escuchador[],
}

function emitir(evento: string) {
  for (const escuchador of estado.escuchadores) escuchador(evento, estado.sesion)
}

export const supabaseSimulado = {
  auth: {
    getSession: vi.fn(async () => ({ data: { session: estado.sesion }, error: null })),
    onAuthStateChange: vi.fn((escuchador: Escuchador) => {
      estado.escuchadores.push(escuchador)
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              estado.escuchadores = estado.escuchadores.filter((e) => e !== escuchador)
            },
          },
        },
      }
    }),
    signInWithPassword: vi.fn(async ({ email, password }: { email: string; password: string }) => {
      if (estado.errorInicioSesion) {
        return { data: { user: null, session: null }, error: estado.errorInicioSesion }
      }
      const cuenta = estado.cuentas.get(email)
      if (!cuenta || cuenta.contrasena !== password) {
        // Supabase responde igual si el correo no existe o la contraseña es incorrecta.
        return {
          data: { user: null, session: null },
          error: new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
        }
      }
      estado.sesion = { user: { id: cuenta.id, email } }
      emitir('SIGNED_IN')
      return { data: { user: estado.sesion.user, session: estado.sesion }, error: null }
    }),
    signOut: vi.fn(async () => {
      estado.sesion = null
      emitir('SIGNED_OUT')
      return { error: null }
    }),
  },
  from: vi.fn(() => ({
    select: () => ({
      eq: (_columna: string, id: string) => ({
        maybeSingle: async () => ({ data: estado.perfiles.get(id) ?? null, error: null }),
      }),
    }),
  })),
}

export const controlSimulado = {
  reiniciar() {
    estado.sesion = null
    estado.perfiles.clear()
    estado.cuentas.clear()
    estado.errorInicioSesion = null
    estado.escuchadores = []
    vi.clearAllMocks()
  },
  /** Crea la cuenta y el perfil del usuario de prueba de ese rol (sin iniciar sesión). */
  registrar(rol: RolPrueba, cambios: Partial<PerfilSimulado> = {}) {
    const u = USUARIOS_PRUEBA[rol]
    estado.cuentas.set(u.correo, { id: u.id, contrasena: 'clave-de-prueba' })
    estado.perfiles.set(u.id, {
      id: u.id,
      nombre: u.nombre,
      rol,
      tripulante_id: rol === 'piloto' ? 't-piloto' : null,
      activo: true,
      ...cambios,
    })
  },
  /** Deja la sesión ya iniciada para el usuario de prueba de ese rol. */
  conSesion(rol: RolPrueba, cambios: Partial<PerfilSimulado> = {}) {
    controlSimulado.registrar(rol, cambios)
    const u = USUARIOS_PRUEBA[rol]
    estado.sesion = { user: { id: u.id, email: u.correo } }
  },
  /** Sesión iniciada de un usuario sin fila en perfiles. */
  conSesionSinPerfil() {
    estado.sesion = { user: { id: 'u-sin-perfil', email: 'sin.perfil@example.com' } }
  },
  fallarInicioSesionSinConexion() {
    estado.errorInicioSesion = new AuthRetryableFetchError('Failed to fetch', 0)
  },
}
