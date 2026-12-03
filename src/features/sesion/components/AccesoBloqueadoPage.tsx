import { useSesion } from '../hooks/useSesion'
import type { MotivoBloqueo } from '../types'

const MENSAJE: Record<MotivoBloqueo, string> = {
  sin_rol: 'Tu usuario no tiene rol asignado, contacta al administrador.',
  inactivo: 'Tu usuario está desactivado, contacta al administrador.',
  error_perfil: 'No se pudo cargar tu perfil. Revisa tu conexión e inténtalo de nuevo.',
}

/** Sesión iniciada, pero sin rol, desactivada o sin perfil legible. */
export function AccesoBloqueadoPage({ motivo }: { motivo: MotivoBloqueo }) {
  const { usuario, cerrarSesion } = useSesion()
  return (
    <main className="pantalla-acceso">
      <section className="tarjeta-acceso">
        <p className="marca-acceso">Reportes de Vuelo</p>
        <h1>Sin acceso</h1>
        <p role="alert">{MENSAJE[motivo]}</p>
        {usuario?.correo && <p>Usuario: {usuario.correo}</p>}
        <button type="button" onClick={() => void cerrarSesion()}>
          Cerrar sesión
        </button>
      </section>
    </main>
  )
}
