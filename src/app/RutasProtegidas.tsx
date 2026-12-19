import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { AccesoBloqueadoPage, SinAccesoPage, useSesion } from '@/features/sesion'
import { Cargando } from '@/shared/ui'
import { rolesDeRuta } from './navegacion'

/** Exige sesión con rol activo. Sin sesión, redirige a /login recordando la ruta pedida. */
export function RequiereSesion() {
  const { estado } = useSesion()
  const location = useLocation()

  if (estado === 'cargando') return <Cargando />
  if (estado === 'sin_sesion') {
    return <Navigate to="/login" replace state={{ desde: location.pathname }} />
  }
  if (estado !== 'activa') return <AccesoBloqueadoPage motivo={estado} />
  return <Outlet />
}

/**
 * Muestra la página solo al admin (Respaldos y Limpieza de Dirección, Fase 8.1: el director ni las
 * ve ni las abre por la URL); al resto, "No tienes acceso". La base también lo impide por RLS.
 */
export function RequiereAdmin({ children }: { children: ReactNode }) {
  const { perfil } = useSesion()
  if (perfil?.rol !== 'admin') return <SinAccesoPage />
  return children
}

/**
 * Muestra la página solo al Director de operaciones (solicitudes de certificado y documentos
 * firmados, Fase 9.3c): el admin ni las ve ni las abre por la URL.
 */
export function RequiereDirector({ children }: { children: ReactNode }) {
  const { perfil } = useSesion()
  if (perfil?.rol !== 'director') return <SinAccesoPage />
  return children
}

/** Muestra la página solo a los roles de esa ruta del menú; al resto, "No tienes acceso". */
export function RequiereRol({ ruta, children }: { ruta: string; children: ReactNode }) {
  const { perfil } = useSesion()
  if (!perfil?.rol || !rolesDeRuta(ruta).includes(perfil.rol)) return <SinAccesoPage />
  return children
}
