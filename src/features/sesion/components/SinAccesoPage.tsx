import { Link } from 'react-router-dom'
import { EncabezadoPagina, EstadoVacio } from '@/shared/ui'

/** Ruta que el rol del usuario no puede ver (comodidad de interfaz; la seguridad es RLS). */
export function SinAccesoPage() {
  return (
    <section>
      <EncabezadoPagina titulo="No tienes acceso" />
      <EstadoVacio titulo="Tu rol no permite ver esta página.">
        <Link to="/">Volver al inicio</Link>
      </EstadoVacio>
    </section>
  )
}
