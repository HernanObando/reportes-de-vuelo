/** Roles de la aplicación (columna perfiles.rol). Ver ADR-0002. */
export const ROLES = ['piloto', 'director', 'admin'] as const
export type Rol = (typeof ROLES)[number]

export const ETIQUETA_ROL: Record<Rol, string> = {
  piloto: 'Piloto',
  director: 'Director',
  admin: 'Administrador',
}

export interface UsuarioSesion {
  id: string
  correo: string | null
}

export interface Perfil {
  id: string
  nombre: string | null
  /** null si el usuario no tiene rol (o el valor guardado no es un rol conocido). */
  rol: Rol | null
  tripulanteId: string | null
  activo: boolean
}

/** Errores de inicio de sesión que se muestran al usuario. No revelan si el correo existe. */
export type ErrorInicioSesion = 'credenciales' | 'sin_conexion' | 'desconocido'

export type ResultadoInicioSesion = { ok: true } | { ok: false; error: ErrorInicioSesion }

export type EstadoSesion =
  'cargando' | 'sin_sesion' | 'sin_rol' | 'inactivo' | 'error_perfil' | 'activa'

/** Estados con sesión iniciada en los que el usuario no puede usar la aplicación. */
export type MotivoBloqueo = 'sin_rol' | 'inactivo' | 'error_perfil'
