import { useId, type ReactNode } from 'react'
import estilos from './Tarjeta.module.css'

interface TarjetaProps {
  titulo?: ReactNode
  /** Botones u otros controles a la derecha del título. */
  acciones?: ReactNode
  /** Nivel del título: h2 por defecto (el h1 es el título de la página). */
  nivel?: 2 | 3
  className?: string
  children?: ReactNode
}

/** Bloque con fondo blanco, borde y sombra suave. Con título, es una región con nombre. */
export function Tarjeta({ titulo, acciones, nivel = 2, className, children }: TarjetaProps) {
  const idTitulo = useId()
  const Titulo = nivel === 2 ? 'h2' : 'h3'
  return (
    <section
      className={[estilos.tarjeta, className].filter(Boolean).join(' ')}
      aria-labelledby={titulo ? idTitulo : undefined}
    >
      {(titulo || acciones) && (
        <header className={estilos.cabecera}>
          {titulo && (
            <Titulo id={idTitulo} className={estilos.titulo}>
              {titulo}
            </Titulo>
          )}
          {acciones && <div className={estilos.acciones}>{acciones}</div>}
        </header>
      )}
      {children}
    </section>
  )
}
