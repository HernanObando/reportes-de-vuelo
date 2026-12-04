import type { ReactNode } from 'react'
import estilos from './EncabezadoPagina.module.css'

interface EncabezadoPaginaProps {
  /** Título de la página (único h1). */
  titulo: string
  subtitulo?: ReactNode
  /** Botones a la derecha del título. */
  acciones?: ReactNode
}

export function EncabezadoPagina({ titulo, subtitulo, acciones }: EncabezadoPaginaProps) {
  return (
    <div className={estilos.encabezado}>
      <div>
        <h1>{titulo}</h1>
        {subtitulo && <p className={estilos.subtitulo}>{subtitulo}</p>}
      </div>
      {acciones && <div className={estilos.acciones}>{acciones}</div>}
    </div>
  )
}
