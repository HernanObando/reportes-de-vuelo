import { NavLink, Outlet } from 'react-router-dom'
import { MENU } from './navegacion'

export function Layout() {
  return (
    <div className="layout">
      <nav className="menu-lateral" aria-label="Menú principal">
        <strong className="marca">Reportes de Vuelo</strong>
        <ul>
          {MENU.map((item) => (
            <li key={item.ruta}>
              <NavLink to={item.ruta}>{item.etiqueta}</NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <main className="contenido">
        <Outlet />
      </main>
    </div>
  )
}
