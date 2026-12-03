import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  cerrarSesion as cerrarSesionEnServidor,
  escucharCambiosDeSesion,
  obtenerPerfil,
  obtenerSesionActual,
} from '../services/sesionService'
import type { EstadoSesion, Perfil, UsuarioSesion } from '../types'
import { ContextoSesion, type ValorSesion } from './ContextoSesion'

const CLAVE_PERFIL = ['sesion', 'perfil'] as const

function calcularEstado(
  sesionCargada: boolean,
  usuario: UsuarioSesion | null,
  perfilPendiente: boolean,
  perfilConError: boolean,
  perfil: Perfil | null,
): EstadoSesion {
  if (!sesionCargada) return 'cargando'
  if (!usuario) return 'sin_sesion'
  if (perfilPendiente) return 'cargando'
  if (perfilConError) return 'error_perfil'
  if (!perfil) return 'sin_rol'
  if (!perfil.activo) return 'inactivo'
  if (!perfil.rol) return 'sin_rol'
  return 'activa'
}

/**
 * Mantiene la sesión de Supabase y el perfil del usuario. La protección de rutas
 * que se apoya en esto es solo comodidad de interfaz: la seguridad real es RLS.
 */
export function ProveedorSesion({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null)
  const [sesionCargada, setSesionCargada] = useState(false)

  useEffect(() => {
    let vigente = true
    const actualizar = (nuevo: UsuarioSesion | null) => {
      if (!vigente) return
      setUsuario((previo) =>
        previo?.id === nuevo?.id && previo?.correo === nuevo?.correo ? previo : nuevo,
      )
      setSesionCargada(true)
    }
    obtenerSesionActual().then(actualizar, () => actualizar(null))
    const dejarDeEscuchar = escucharCambiosDeSesion(actualizar)
    return () => {
      vigente = false
      dejarDeEscuchar()
    }
  }, [])

  const usuarioId = usuario?.id ?? null
  const consultaPerfil = useQuery({
    queryKey: [...CLAVE_PERFIL, usuarioId],
    queryFn: () => (usuarioId ? obtenerPerfil(usuarioId) : Promise.resolve(null)),
    enabled: usuarioId !== null,
  })

  const cerrarSesion = useCallback(async () => {
    await cerrarSesionEnServidor()
    queryClient.removeQueries({ queryKey: CLAVE_PERFIL })
  }, [queryClient])

  const perfil = usuario ? (consultaPerfil.data ?? null) : null
  const estado = calcularEstado(
    sesionCargada,
    usuario,
    consultaPerfil.isPending,
    consultaPerfil.isError,
    perfil,
  )

  const valor = useMemo<ValorSesion>(
    () => ({ estado, usuario, perfil, cargando: estado === 'cargando', cerrarSesion }),
    [estado, usuario, perfil, cerrarSesion],
  )

  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>
}
