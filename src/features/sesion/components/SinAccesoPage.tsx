import { Link } from 'react-router-dom'

/** Ruta que el rol del usuario no puede ver (comodidad de interfaz; la seguridad es RLS). */
export function SinAccesoPage() {
  return (
    <section>
      <h1>No tienes acceso</h1>
      <p>Tu rol no permite ver esta página.</p>
      <p>
        <Link to="/">Volver al inicio</Link>
      </p>
    </section>
  )
}
