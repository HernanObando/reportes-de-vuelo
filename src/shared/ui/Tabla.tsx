import type { ReactNode } from 'react'
import estilos from './Tabla.module.css'

interface TablaProps {
  /** Nombre accesible de la tabla (se lee como título). */
  etiqueta: string
  children: ReactNode
}

/**
 * Tabla con desplazamiento horizontal en pantallas pequeñas. El contenedor es una
 * región enfocable para que también se pueda desplazar con el teclado.
 */
export function Tabla({ etiqueta, children }: TablaProps) {
  return (
    <div className={estilos.contenedor} role="region" aria-label={etiqueta} tabIndex={0}>
      <table className={estilos.tabla}>
        <caption className="solo-lector">{etiqueta}</caption>
        {children}
      </table>
    </div>
  )
}
