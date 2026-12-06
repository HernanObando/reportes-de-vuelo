import { NavLink, Outlet } from 'react-router-dom'
import estilos from './reportes.module.css'

const SECCIONES = [
  { ruta: '/direccion/aerocivil/reportes', etiqueta: 'Reportes' },
  { ruta: '/direccion/aerocivil/estadisticas', etiqueta: 'Estadísticas' },
  { ruta: '/direccion/aerocivil/bases-de-datos', etiqueta: 'Bases de datos' },
  { ruta: '/direccion/aerocivil/importar', etiqueta: 'Importar Excel' },
] as const

/**
 * Dirección → Aerocivil: contenedor con sus cuatro secciones (reportes mensuales de la Fase 7.1,
 * estadísticas y bases de datos de la Fase 8.1, importar Excel de la Fase 8.2). Director y admin.
 */
export function AerocivilLayout() {
  return (
    <>
      <nav aria-label="Secciones de Aerocivil" className={estilos.secciones}>
        {SECCIONES.map((s) => (
          <NavLink key={s.ruta} to={s.ruta} className={estilos.seccion}>
            {s.etiqueta}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  )
}
