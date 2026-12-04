import type { ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import estilos from './Boton.module.css'

export type VarianteBoton = 'primario' | 'secundario' | 'peligro' | 'texto'

export interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBoton
  /** "pequeno" para acciones dentro de tablas y listas. */
  tamano?: 'normal' | 'pequeno'
  /** Deshabilita el botón y muestra el texto de carga (por ejemplo "Guardando…"). */
  cargando?: boolean
  textoCargando?: string
}

export function Boton({
  variante = 'primario',
  tamano = 'normal',
  cargando = false,
  textoCargando,
  type = 'button',
  disabled,
  className,
  children,
  ...resto
}: BotonProps) {
  const clases = [estilos.boton, estilos[variante], estilos[tamano], className]
    .filter(Boolean)
    .join(' ')
  return (
    <button
      type={type}
      className={clases}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      {...resto}
    >
      {cargando && textoCargando ? textoCargando : children}
    </button>
  )
}

export interface EnlaceBotonProps extends LinkProps {
  variante?: VarianteBoton
  tamano?: 'normal' | 'pequeno'
}

/** Enlace de navegación con el aspecto de un botón (por ejemplo "+ Nuevo tripulante"). */
export function EnlaceBoton({
  variante = 'primario',
  tamano = 'normal',
  className,
  ...resto
}: EnlaceBotonProps) {
  const clases = [estilos.boton, estilos[variante], estilos[tamano], className]
    .filter(Boolean)
    .join(' ')
  return <Link className={clases} {...resto} />
}
