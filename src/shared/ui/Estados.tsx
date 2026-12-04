import type { ReactNode } from 'react'
import { Boton } from './Boton'
import estilos from './Estados.module.css'

/** Indicador de carga accesible (role="status"). */
export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <p className={estilos.cargando} role="status">
      <span className={estilos.giro} aria-hidden="true" />
      {texto}
    </p>
  )
}

interface EstadoVacioProps {
  titulo: string
  children?: ReactNode
  /** Acción sugerida, por ejemplo un botón "Nuevo tripulante". */
  accion?: ReactNode
}

/** Mensaje cuando una lista no tiene elementos. */
export function EstadoVacio({ titulo, children, accion }: EstadoVacioProps) {
  return (
    <div className={estilos.vacio}>
      <p className={estilos.tituloVacio}>{titulo}</p>
      {children && <div className={estilos.detalle}>{children}</div>}
      {accion}
    </div>
  )
}

interface MensajeErrorProps {
  /** Mensaje en español para el usuario. */
  mensaje: string
  titulo?: string
  /** Si se indica, muestra el botón "Reintentar". */
  alReintentar?: () => void
}

/** Error al cargar o guardar (role="alert"). */
export function MensajeError({
  mensaje,
  titulo = 'No se pudo completar la acción',
  alReintentar,
}: MensajeErrorProps) {
  return (
    <div className={estilos.error} role="alert">
      <p className={estilos.tituloError}>{titulo}</p>
      <p className={estilos.detalle}>{mensaje}</p>
      {alReintentar && (
        <Boton variante="secundario" tamano="pequeno" onClick={alReintentar}>
          Reintentar
        </Boton>
      )}
    </div>
  )
}
