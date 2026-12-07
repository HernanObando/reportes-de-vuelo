import type { ChangeEvent } from 'react'
import { formatearDuracionEscrita } from '@/domain/tiempos'
import { CampoTexto, type CampoTextoProps } from './Campo'

/**
 * Campo de una duración "H:MM" (H-04). Abre el teclado numérico con separador y acepta solo
 * números ("0200"); al salir del campo muestra lo escrito como "H:MM". No reformatea mientras se
 * escribe: los dígitos cambiarían de sitio. Sirve con `register` de react-hook-form y controlado.
 */
export function CampoDuracion({ onChange, onBlur, ...resto }: CampoTextoProps) {
  return (
    <CampoTexto
      inputMode="decimal"
      autoComplete="off"
      placeholder="H:MM"
      {...resto}
      onChange={onChange}
      onBlur={(e) => {
        const formateado = formatearDuracionEscrita(e.target.value)
        if (!e.target.readOnly && formateado !== e.target.value) {
          e.target.value = formateado
          // Se avisa como un cambio para que el formulario se quede con el texto formateado.
          onChange?.({ ...e, type: 'change' } as unknown as ChangeEvent<HTMLInputElement>)
        }
        onBlur?.(e)
      }}
    />
  )
}
