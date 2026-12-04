import { Link, Outlet, useLocation } from 'react-router-dom'
import { EncabezadoPagina } from '@/shared/ui'
import estilos from './direccion.module.css'

const RUTA_AEROPUERTOS = '/direccion/aeropuertos'

/**
 * Dirección (director y admin). Contenedor de sus secciones: tablero de operaciones de la
 * tripulación (Fase 3.1; incluye la ficha y el alta de tripulantes) y aeropuertos (Fase 3.2).
 */
export function DireccionPage() {
  const { pathname } = useLocation()
  const enAeropuertos = pathname.startsWith(RUTA_AEROPUERTOS)
  return (
    <section>
      <EncabezadoPagina
        titulo="Dirección"
        subtitulo="Tripulantes, certificados y vencimientos; lista de aeropuertos."
      />
      <nav aria-label="Secciones de Dirección" className={estilos.secciones}>
        <Link
          to="/direccion"
          className={estilos.seccion}
          aria-current={enAeropuertos ? undefined : 'page'}
        >
          Tablero de operaciones
        </Link>
        <Link
          to={RUTA_AEROPUERTOS}
          className={estilos.seccion}
          aria-current={enAeropuertos ? 'page' : undefined}
        >
          Aeropuertos
        </Link>
      </nav>
      <Outlet />
    </section>
  )
}
