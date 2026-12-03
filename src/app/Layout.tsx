import { NavLink, Outlet } from 'react-router-dom'
import { ETIQUETA_ROL, useSesion } from '@/features/sesion'
import { menuDelRol } from './navegacion'

export function Layout() {
  const { usuario, perfil, cerrarSesion } = useSesion()
  const menu = perfil?.rol ? menuDelRol(perfil.rol) : []
  const nombre = perfil?.nombre ?? usuario?.correo ?? ''

  return (
    <div className="layout">
      <nav className="menu-lateral" aria-label="Menú principal">
        <strong className="marca">Reportes de Vuelo</strong>
        <ul>
          {menu.map((item) => (
            <li key={item.ruta}>
              <NavLink to={item.ruta}>{item.etiqueta}</NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="principal">
        <header className="encabezado">
          <div className="usuario">
            <span className="usuario-nombre">{nombre}</span>
            {perfil?.nombre && usuario?.correo && (
              <span className="usuario-correo">{usuario.correo}</span>
            )}
            {perfil?.rol && <span className="usuario-rol">{ETIQUETA_ROL[perfil.rol]}</span>}
          </div>
          <button type="button" onClick={() => void cerrarSesion()}>
            Cerrar sesión
          </button>
        </header>
        <main className="contenido">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
