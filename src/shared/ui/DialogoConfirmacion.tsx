import type { ReactNode } from 'react'
import { Boton } from './Boton'
import { Dialogo } from './Dialogo'

interface DialogoConfirmacionProps {
  abierto: boolean
  titulo: string
  children: ReactNode
  textoConfirmar: string
  alConfirmar: () => void
  alCancelar: () => void
  /** Acción destructiva (eliminar): botón rojo. */
  peligroso?: boolean
  /** Mientras se ejecuta la acción: deshabilita los botones y no deja cerrar. */
  procesando?: boolean
}

/** Confirmación con el Diálogo de la aplicación (nunca confirm() del navegador). */
export function DialogoConfirmacion({
  abierto,
  titulo,
  children,
  textoConfirmar,
  alConfirmar,
  alCancelar,
  peligroso = false,
  procesando = false,
}: DialogoConfirmacionProps) {
  return (
    <Dialogo
      abierto={abierto}
      titulo={titulo}
      alCerrar={alCancelar}
      cerrable={!procesando}
      pie={
        <>
          <Boton variante="secundario" onClick={alCancelar} disabled={procesando}>
            Cancelar
          </Boton>
          <Boton
            variante={peligroso ? 'peligro' : 'primario'}
            onClick={alConfirmar}
            cargando={procesando}
            textoCargando="Procesando…"
          >
            {textoConfirmar}
          </Boton>
        </>
      }
    >
      {children}
    </Dialogo>
  )
}
