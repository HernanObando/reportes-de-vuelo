import { NavLink, Outlet } from 'react-router-dom'
import { useSesion } from '@/features/sesion'
import estilos from './reportes.module.css'

const SECCIONES = [
  { ruta: '/direccion/aerocivil/reportes', etiqueta: 'Reportes' },
  { ruta: '/direccion/aerocivil/estadisticas', etiqueta: 'Estadísticas' },
  { ruta: '/direccion/aerocivil/bases-de-datos', etiqueta: 'Bases de datos' },
  { ruta: '/direccion/aerocivil/importar', etiqueta: 'Importar Excel', soloAdmin: true },
] as const

/**
 * Dirección → Aerocivil: contenedor con sus cuatro secciones (reportes mensuales de la Fase 7.1,
 * estadísticas y bases de datos de la Fase 8.1, importar Excel de la Fase 8.2). Director y admin;
 * «Importar Excel» solo la ve el admin.
 */
export function AerocivilLayout() {
  const { perfil } = useSesion()
  const secciones = SECCIONES.filter((s) => !('soloAdmin' in s) || perfil?.rol === 'admin')
  return (
    <>
      <nav aria-label="Secciones de Aerocivil" className={estilos.secciones}>
        {secciones.map((s) => (
          <NavLink key={s.ruta} to={s.ruta} className={estilos.seccion}>
            {s.etiqueta}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  )
}
