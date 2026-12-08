import { ChartColumn, Database, FileText, FileUp } from 'lucide-react'
import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useSesion } from '@/features/sesion'
import { Cargando } from '@/shared/ui'
import estilos from './reportes.module.css'

const SECCIONES = [
  { ruta: '/direccion/aerocivil/reportes', etiqueta: 'Reportes', icono: FileText },
  { ruta: '/direccion/aerocivil/estadisticas', etiqueta: 'Estadísticas', icono: ChartColumn },
  { ruta: '/direccion/aerocivil/bases-de-datos', etiqueta: 'Bases de datos', icono: Database },
  {
    ruta: '/direccion/aerocivil/importar',
    etiqueta: 'Importar Excel',
    icono: FileUp,
    soloAdmin: true,
  },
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
            <s.icono size={16} aria-hidden="true" />
            {s.etiqueta}
          </NavLink>
        ))}
      </nav>
      <Suspense fallback={<Cargando />}>
        <Outlet />
      </Suspense>
    </>
  )
}
