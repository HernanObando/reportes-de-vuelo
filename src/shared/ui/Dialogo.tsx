import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import estilos from './Dialogo.module.css'

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

interface DialogoProps {
  abierto: boolean
  titulo: string
  /** Se llama con Escape, con el botón ✕ o desde los botones del pie. */
  alCerrar: () => void
  /** Botones del pie (Cancelar, Guardar…). */
  pie?: ReactNode
  /** false mientras se guarda: Escape y ✕ no cierran. */
  cerrable?: boolean
  ancho?: 'normal' | 'amplio'
  children: ReactNode
}

/**
 * Diálogo modal accesible: role="dialog", aria-modal, título como nombre, foco atrapado
 * dentro, Escape para cerrar y devolución del foco al elemento que lo abrió.
 * Reemplaza a alert()/confirm() del navegador.
 */
export function Dialogo({
  abierto,
  titulo,
  alCerrar,
  pie,
  cerrable = true,
  ancho = 'normal',
  children,
}: DialogoProps) {
  const idTitulo = useId()
  const refPanel = useRef<HTMLDivElement>(null)
  const refCerrar = useRef(alCerrar)
  const refCerrable = useRef(cerrable)

  useEffect(() => {
    refCerrar.current = alCerrar
    refCerrable.current = cerrable
  })

  useEffect(() => {
    if (!abierto) return
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const panel = refPanel.current
    const enfocables = () =>
      panel ? Array.from(panel.querySelectorAll<HTMLElement>(ENFOCABLES)) : []

    const cuerpo = panel?.querySelector<HTMLElement>('[data-cuerpo-dialogo]')
    const primero = cuerpo?.querySelector<HTMLElement>(ENFOCABLES) ?? enfocables()[0] ?? panel
    primero?.focus()

    const alTeclado = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        evento.stopPropagation()
        if (refCerrable.current) refCerrar.current()
        return
      }
      if (evento.key !== 'Tab') return
      const lista = enfocables()
      if (lista.length === 0) return
      const inicio = lista[0]
      const fin = lista[lista.length - 1]
      if (evento.shiftKey && document.activeElement === inicio) {
        evento.preventDefault()
        fin.focus()
      } else if (!evento.shiftKey && document.activeElement === fin) {
        evento.preventDefault()
        inicio.focus()
      }
    }

    document.addEventListener('keydown', alTeclado)
    const desbordeAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alTeclado)
      document.body.style.overflow = desbordeAnterior
      anterior?.focus()
    }
  }, [abierto])

  if (!abierto) return null

  return createPortal(
    <div className={estilos.fondo}>
      <div
        ref={refPanel}
        className={`${estilos.panel} ${estilos[ancho]}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
      >
        <header className={estilos.cabecera}>
          <h2 id={idTitulo} className={estilos.titulo}>
            {titulo}
          </h2>
          <button
            type="button"
            className={estilos.cerrar}
            aria-label="Cerrar"
            onClick={() => cerrable && alCerrar()}
            disabled={!cerrable}
          >
            ✕
          </button>
        </header>
        <div className={estilos.cuerpo} data-cuerpo-dialogo>
          {children}
        </div>
        {pie && <footer className={estilos.pie}>{pie}</footer>}
      </div>
    </div>,
    document.body,
  )
}
