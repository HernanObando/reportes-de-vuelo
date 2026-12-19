import { isAuthApiError, isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { ErrorDeDatos, MENSAJE_POR_MOTIVO } from '@/lib/errores'
import type { Tables } from '@/lib/database.types'
import {
  ROLES,
  type ErrorInicioSesion,
  type Perfil,
  type ResultadoInicioSesion,
  type Rol,
  type UsuarioSesion,
} from '../types'

type FilaPerfil = Pick<Tables<'perfiles'>, 'id' | 'nombre' | 'rol' | 'tripulante_id' | 'activo'>

function aUsuario(sesion: Session): UsuarioSesion {
  return { id: sesion.user.id, correo: sesion.user.email ?? null }
}

function esRol(valor: string | null): valor is Rol {
  return valor !== null && (ROLES as readonly string[]).includes(valor)
}

function aPerfil(fila: FilaPerfil): Perfil {
  return {
    id: fila.id,
    nombre: fila.nombre,
    rol: esRol(fila.rol) ? fila.rol : null,
    tripulanteId: fila.tripulante_id,
    activo: fila.activo,
  }
}

/**
 * Traduce el error de Supabase Auth a un caso que se puede mostrar sin revelar si
 * el correo existe: Supabase responde "invalid_credentials" tanto si el correo no
 * existe como si la contraseña es incorrecta. Un fallo de red llega como
 * AuthRetryableFetchError.
 */
export function clasificarErrorInicioSesion(error: unknown): ErrorInicioSesion {
  if (isAuthRetryableFetchError(error)) return 'sin_conexion'
  if (isAuthApiError(error) && error.code === 'invalid_credentials') return 'credenciales'
  return 'desconocido'
}

export async function iniciarSesion(
  correo: string,
  contrasena: string,
): Promise<ResultadoInicioSesion> {
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: correo,
      password: contrasena,
    })
    return error ? { ok: false, error: clasificarErrorInicioSesion(error) } : { ok: true }
  } catch (error) {
    return { ok: false, error: clasificarErrorInicioSesion(error) }
  }
}

/** Cierra la sesión solo en este dispositivo (funciona también sin conexión). */
export async function cerrarSesion(): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) throw error
}

export async function obtenerSesionActual(): Promise<UsuarioSesion | null> {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session ? aUsuario(data.session) : null
}

/** Avisa cada vez que cambia la sesión. Devuelve la función para dejar de escuchar. */
export function escucharCambiosDeSesion(
  alCambiar: (usuario: UsuarioSesion | null) => void,
): () => void {
  const { data } = supabase.auth.onAuthStateChange((_evento, sesion) => {
    alCambiar(sesion ? aUsuario(sesion) : null)
  })
  return () => data.subscription.unsubscribe()
}

/** Perfil del usuario (RLS: cada usuario puede leer el suyo). null si no existe. */
export async function obtenerPerfil(usuarioId: string): Promise<Perfil | null> {
  const { data, error } = await supabase
    .from('perfiles')
    .select('id, nombre, rol, tripulante_id, activo')
    .eq('id', usuarioId)
    .maybeSingle()
  if (error) throw error
  return data ? aPerfil(data) : null
}

/** Mensaje cuando la contraseña que se vuelve a pedir no es la de la cuenta (Fase 9.3c). */
export const CONTRASENA_INCORRECTA = 'Contraseña incorrecta'

/**
 * Vuelve a pedir la contraseña de la cuenta abierta antes de una acción delicada (firmar o cambiar
 * la firma del Director de operaciones, Fase 9.3c, ADR-0022): inicia sesión de nuevo con el mismo
 * correo. Supabase Auth la verifica y el token nuevo queda con la hora de este inicio de sesión
 * (dato «amr»), que la base exige para entregar o cambiar la firma. Si la contraseña no es
 * correcta, la sesión abierta sigue igual y se lanza ErrorDeDatos «Contraseña incorrecta».
 */
export async function confirmarContrasena(contrasena: string): Promise<void> {
  const { data, error: errorSesion } = await supabase.auth.getSession()
  const correo = data.session?.user.email
  if (errorSesion || !correo) {
    throw new ErrorDeDatos('sin_permiso', 'Tu sesión se cerró. Vuelve a iniciar sesión.')
  }
  let error: unknown
  try {
    ;({ error } = await supabase.auth.signInWithPassword({ email: correo, password: contrasena }))
  } catch (excepcion) {
    error = excepcion
  }
  if (!error) return
  const caso = clasificarErrorInicioSesion(error)
  if (caso === 'credenciales') throw new ErrorDeDatos('sin_permiso', CONTRASENA_INCORRECTA, error)
  if (caso === 'sin_conexion') {
    throw new ErrorDeDatos('sin_conexion', MENSAJE_POR_MOTIVO.sin_conexion, error)
  }
  throw new ErrorDeDatos(
    'desconocido',
    'No se pudo comprobar la contraseña. Inténtalo de nuevo.',
    error,
  )
}
