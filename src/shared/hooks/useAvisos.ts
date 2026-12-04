import { useContext } from 'react'
import { ContextoAvisos, type ValorAvisos } from '@/shared/ui/contextoAvisos'

/** Muestra avisos breves (toast). Requiere ProveedorAvisos (en app/Providers). */
export function useAvisos(): ValorAvisos {
  const valor = useContext(ContextoAvisos)
  if (!valor) throw new Error('useAvisos se usa dentro de ProveedorAvisos.')
  return valor
}
