import { Boton } from '@/shared/ui'
import { useSesion } from '../hooks/useSesion'
import type { MotivoBloqueo } from '../types'
import estilos from './acceso.module.css'

const MENSAJE: Record<MotivoBloqueo, string> = {
  sin_rol: 'Tu usuario no tiene rol asignado, contacta al administrador.',
  inactivo: 'Tu usuario está desactivado, contacta al administrador.',
  error_perfil: 'No se pudo cargar tu perfil. Revisa tu conexión e inténtalo de nuevo.',
}

/** Sesión iniciada, pero sin rol, desactivada o sin perfil legible. */
export function AccesoBloqueadoPage({ motivo }: { motivo: MotivoBloqueo }) {
  const { usuario, cerrarSesion } = useSesion()
  return (
    <main className={estilos.pantalla}>
      <section className={estilos.tarjeta}>
        <div className={estilos.marca}>
          <span className={estilos.logo} aria-hidden="true">
            ✈
          </span>
          <p>Reportes de Vuelo</p>
        </div>
        <h1>Sin acceso</h1>
        <p role="alert">{MENSAJE[motivo]}</p>
        {usuario?.correo && <p>Usuario: {usuario.correo}</p>}
        <Boton onClick={() => void cerrarSesion()}>Cerrar sesión</Boton>
      </section>
    </main>
  )
}
