import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { ETIQUETA_ROL, useSesion } from '@/features/sesion'
import { Cargando } from '@/shared/ui'
import { menuDelRol } from './navegacion'
import { RelojEncabezado } from './RelojEncabezado'
import estilos from './Layout.module.css'

export function Layout() {
  const { usuario, perfil, cerrarSesion } = useSesion()
  const menu = perfil?.rol ? menuDelRol(perfil.rol) : []
  const nombre = perfil?.nombre ?? usuario?.correo ?? ''
  const { pathname } = useLocation()
  // En pantallas pequeñas el menú es un panel que se abre con el botón "Menú".
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [rutaDelMenu, setRutaDelMenu] = useState(pathname)

  // Al navegar se cierra el panel (ajuste de estado durante el render, sin efecto).
  if (rutaDelMenu !== pathname) {
    setRutaDelMenu(pathname)
    setMenuAbierto(false)
  }

  useEffect(() => {
    if (!menuAbierto) return
    const alTeclado = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') setMenuAbierto(false)
    }
    document.addEventListener('keydown', alTeclado)
    return () => document.removeEventListener('keydown', alTeclado)
  }, [menuAbierto])

  return (
    <div className={estilos.layout}>
      <a className={estilos.saltar} href="#contenido">
        Saltar al contenido
      </a>
      <nav
        id="menu-principal"
        className={`${estilos.menu} ${menuAbierto ? estilos.menuAbierto : ''}`}
        aria-label="Menú principal"
      >
        <div className={estilos.marca}>
          <span className={estilos.logo} aria-hidden="true">
            ✈
          </span>
          <span>
            Reportes de Vuelo
            <small>Operaciones y tripulación</small>
          </span>
        </div>
        <ul className={estilos.lista}>
          {menu.map((item) => (
            <li key={item.ruta}>
              <NavLink
                to={item.ruta}
                className={({ isActive }) =>
                  isActive ? `${estilos.enlace} ${estilos.activo}` : estilos.enlace
                }
              >
                <item.icono className={estilos.icono} size={20} aria-hidden="true" />
                <span>{item.etiqueta}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      {menuAbierto && (
        <div className={estilos.velo} aria-hidden="true" onClick={() => setMenuAbierto(false)} />
      )}
      <div className={estilos.principal}>
        <header className={estilos.encabezado}>
          <button
            type="button"
            className={estilos.botonMenu}
            aria-expanded={menuAbierto}
            aria-controls="menu-principal"
            onClick={() => setMenuAbierto((abierto) => !abierto)}
          >
            <span aria-hidden="true">☰</span> Menú
          </button>
          <RelojEncabezado />
          <div className={estilos.usuario}>
            <span className={estilos.usuarioNombre}>{nombre}</span>
            {perfil?.nombre && usuario?.correo && (
              <span className={estilos.usuarioCorreo}>{usuario.correo}</span>
            )}
            {perfil?.rol && <span className={estilos.usuarioRol}>{ETIQUETA_ROL[perfil.rol]}</span>}
          </div>
          <button
            type="button"
            className={estilos.cerrarSesion}
            onClick={() => void cerrarSesion()}
          >
            Cerrar sesión
          </button>
        </header>
        <main id="contenido" className={estilos.contenido} tabIndex={-1}>
          <Suspense fallback={<Cargando />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
