import { useState } from 'react'
import { fechaEnBogota } from '@/domain/tiempos'

/**
 * Fecha de hoy en Colombia ("YYYY-MM-DD"), fija mientras la pantalla está montada. Las
 * reglas de src/domain reciben "hoy" como parámetro; este hook es el único que lo lee del reloj.
 */
export function useHoy(): string {
  const [hoy] = useState(() => fechaEnBogota(new Date()))
  return hoy
}
