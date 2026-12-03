import { useMutation } from '@tanstack/react-query'
import { iniciarSesion } from '../services/sesionService'

export interface CredencialesInicioSesion {
  correo: string
  contrasena: string
}

/** Inicia sesión con correo y contraseña. El resultado indica el error, si lo hubo. */
export function useIniciarSesion() {
  return useMutation({
    mutationFn: ({ correo, contrasena }: CredencialesInicioSesion) =>
      iniciarSesion(correo, contrasena),
  })
}
