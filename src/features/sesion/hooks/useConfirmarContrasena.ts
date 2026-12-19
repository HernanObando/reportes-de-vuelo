import { useMutation } from '@tanstack/react-query'
import { confirmarContrasena } from '../services/sesionService'

/**
 * Vuelve a verificar la contraseña de la cuenta abierta (Fase 9.3c). Falla con «Contraseña
 * incorrecta» si no lo es; la sesión abierta no cambia.
 */
export function useConfirmarContrasena() {
  return useMutation({ mutationFn: (contrasena: string) => confirmarContrasena(contrasena) })
}
