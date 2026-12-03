import { useContext } from 'react'
import { ContextoSesion, type ValorSesion } from './ContextoSesion'

/** Usuario, perfil (rol y tripulante vinculado) y estado de la sesión. */
export function useSesion(): ValorSesion {
  const valor = useContext(ContextoSesion)
  if (!valor) throw new Error('useSesion debe usarse dentro de ProveedorSesion.')
  return valor
}
