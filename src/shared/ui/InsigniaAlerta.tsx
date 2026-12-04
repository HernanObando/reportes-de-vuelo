import type { ReactNode } from 'react'
import estilos from './InsigniaAlerta.module.css'

export type NivelAlerta = 'verde' | 'ambar' | 'rojo' | 'neutro'

/** Símbolo que acompaña al color: la alerta nunca depende solo del color. */
const SIMBOLO: Record<NivelAlerta, string> = {
  verde: '✓',
  ambar: '!',
  rojo: '✕',
  neutro: '•',
}

interface InsigniaAlertaProps {
  nivel: NivelAlerta
  /** Texto visible de la alerta (por ejemplo "Vencido"). Es obligatorio. */
  children: ReactNode
}

export function InsigniaAlerta({ nivel, children }: InsigniaAlertaProps) {
  return (
    <span className={`${estilos.insignia} ${estilos[nivel]}`} data-nivel={nivel}>
      <span aria-hidden="true" className={estilos.simbolo}>
        {SIMBOLO[nivel]}
      </span>
      {children}
    </span>
  )
}
