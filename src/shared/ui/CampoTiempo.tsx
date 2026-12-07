import { useRef, type ChangeEvent } from 'react'
import { formatearTiempoEscrito, type TipoDeTiempo } from '@/domain/tiempos'
import { CampoTexto, type CampoTextoProps } from './Campo'
import estilos from './Campo.module.css'

export interface CampoTiempoProps extends CampoTextoProps {
  /** Hora del día (00:00 a 23:59) o duración (horas sin límite). */
  tipo: TipoDeTiempo
}

/**
 * Campo de un tiempo "HH:MM" (H-04). La persona escribe como siempre; no hay máscara. Al tocarlo
 * se selecciona todo para escribir encima y al salir muestra lo que quedó. Ningún teclado numérico
 * del iPhone asegura la tecla ":", así que al lado va un botón que la escribe. Sirve con `register`
 * de react-hook-form y controlado.
 */
export function CampoTiempo({
  tipo,
  onChange,
  onBlur,
  onFocus,
  onMouseUp,
  ref,
  ...resto
}: CampoTiempoProps) {
  const entrada = useRef<HTMLInputElement | null>(null)
  const boton = useRef<HTMLButtonElement | null>(null)
  const recienEnfocado = useRef(false)

  /** Cambia el texto del campo y lo avisa al formulario. */
  function escribir(input: HTMLInputElement, valor: string) {
    input.value = valor
    onChange?.({
      target: input,
      currentTarget: input,
      type: 'change',
    } as unknown as ChangeEvent<HTMLInputElement>)
  }

  function formatear(input: HTMLInputElement) {
    const formateado = formatearTiempoEscrito(input.value, tipo)
    if (!input.readOnly && formateado !== input.value) escribir(input, formateado)
  }

  /** Escribe ":" donde está el cursor (reemplaza lo seleccionado). Nunca pone dos. */
  function insertarDosPuntos() {
    const input = entrada.current
    if (!input) return
    const desde = input.selectionStart ?? input.value.length
    const hasta = input.selectionEnd ?? input.value.length
    input.focus()
    const antes = input.value.slice(0, desde)
    const despues = input.value.slice(hasta)
    if (!(antes + despues).includes(':')) escribir(input, `${antes}:${despues}`)
    const cursor = input.value.indexOf(':') + 1
    input.setSelectionRange(cursor, cursor)
  }

  return (
    <CampoTexto
      inputMode="decimal"
      autoComplete="off"
      placeholder="HH:MM (ej. 10:00)"
      {...resto}
      ref={(nodo) => {
        entrada.current = nodo
        if (typeof ref === 'function') ref(nodo)
        else if (ref) ref.current = nodo
      }}
      onChange={onChange}
      onFocus={(e) => {
        const input = e.target
        const valor = input.value
        input.select()
        recienEnfocado.current = valor !== ''
        // Safari de iOS puede quitar la selección después del toque: se repite si no han escrito.
        if (valor !== '') {
          requestAnimationFrame(() => {
            if (document.activeElement === input && input.value === valor) input.select()
          })
        }
        onFocus?.(e)
      }}
      onMouseUp={(e) => {
        // El clic que dio el foco no debe deshacer la selección.
        if (recienEnfocado.current) e.preventDefault()
        recienEnfocado.current = false
        onMouseUp?.(e)
      }}
      onBlur={(e) => {
        // Si el foco pasa al botón ":", la persona todavía está escribiendo.
        if (e.relatedTarget !== boton.current) formatear(e.target)
        onBlur?.(e)
      }}
      // El botón va siempre (oculto si no se puede escribir): quitarlo volvería a crear el campo.
      junto={(idEtiqueta) => (
        <button
          ref={boton}
          type="button"
          hidden={resto.readOnly || resto.disabled}
          className={estilos.dosPuntos}
          aria-label="Escribir dos puntos"
          aria-describedby={idEtiqueta}
          // Que tocarlo no le quite el foco (ni el teclado) al campo.
          onMouseDown={(e) => e.preventDefault()}
          onClick={insertarDosPuntos}
          onBlur={(e) => {
            if (e.relatedTarget !== entrada.current && entrada.current) formatear(entrada.current)
          }}
        >
          :
        </button>
      )}
    />
  )
}
