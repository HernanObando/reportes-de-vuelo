import { createContext } from 'react'

export type TipoAviso = 'exito' | 'error' | 'info'

export interface Aviso {
  id: number
  tipo: TipoAviso
  mensaje: string
}

/** Tiempo en pantalla de cada aviso (los de error, más largos). */
export const DURACION_AVISO_MS: Record<TipoAviso, number> = {
  exito: 4000,
  info: 4000,
  error: 8000,
}

export interface ValorAvisos {
  /** Muestra un aviso breve (toast). Los de error se anuncian como alerta. */
  avisar: (tipo: TipoAviso, mensaje: string) => void
}

export const ContextoAvisos = createContext<ValorAvisos | null>(null)
