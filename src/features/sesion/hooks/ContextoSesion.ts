import { createContext } from 'react'
import type { EstadoSesion, Perfil, UsuarioSesion } from '../types'

export interface ValorSesion {
  estado: EstadoSesion
  usuario: UsuarioSesion | null
  perfil: Perfil | null
  cargando: boolean
  cerrarSesion: () => Promise<void>
}

export const ContextoSesion = createContext<ValorSesion | null>(null)
