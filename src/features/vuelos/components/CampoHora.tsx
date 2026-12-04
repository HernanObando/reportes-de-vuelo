import type { UseFormRegisterReturn } from 'react-hook-form'
import { CampoTexto } from '@/shared/ui'
import { formatearHoraEscrita } from './formato'

interface CampoHoraProps {
  etiqueta: string
  registro: UseFormRegisterReturn
  error?: string
}

/** Hora de 24 h "HH:MM". */
export function CampoHora({ etiqueta, registro, error }: CampoHoraProps) {
  const { onChange, ...resto } = registro
  return (
    <CampoTexto
      etiqueta={etiqueta}
      error={error}
      inputMode="numeric"
      placeholder="HH:MM"
      maxLength={5}
      autoComplete="off"
      {...resto}
      onChange={(e) => {
        e.target.value = formatearHoraEscrita(e.target.value)
        return onChange(e)
      }}
    />
  )
}
