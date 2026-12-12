import {
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from 'react'
import {
  completarParte,
  completarTiempo,
  errorDeTiempo,
  partesDeTiempo,
  repartirTiempo,
  tiempoEnPalabras,
  unirTiempo,
  type PartesDeTiempo,
  type TipoDeTiempo,
} from '@/domain/tiempos'
import { Pie } from './Campo'
import estilos from './Campo.module.css'

export interface CampoTiempoProps {
  /** Hora del día (00:00 a 23:59) o duración (horas sin límite). */
  tipo: TipoDeTiempo
  etiqueta: string
  /** El tiempo como texto "HH:MM"; a medio escribir puede ser "10:" o ":30". */
  value: string
  onChange: (texto: string) => void
  /** Se llama al salir del campo completo, no al pasar de horas a minutos. */
  onBlur?: () => void
  /** Va a la parte de las horas (react-hook-form la usa para enfocar el error). */
  ref?: Ref<HTMLInputElement>
  error?: string
  ayuda?: ReactNode
  /** Texto corto a la derecha de la casilla (por ejemplo «COL» o «UTC»). */
  sufijo?: string
  readOnly?: boolean
  disabled?: boolean
}

type Parte = keyof PartesDeTiempo

const SEPARADORES = [':', '.', ',']

/** Cuál de las dos partes es (cada `input` la lleva en `data-parte`). */
const parteDe = (input: HTMLInputElement) => input.dataset.parte as Parte

/** ¿`nuevo` es `previo` con un solo dígito de más? (se tecleó en una parte ya llena). */
function esUnDigitoDeMas(previo: string, nuevo: string): boolean {
  return (
    previo.length === 2 &&
    nuevo.length === 3 &&
    [0, 1, 2].some((i) => nuevo.slice(0, i) + nuevo.slice(i + 1) === previo)
  )
}

/**
 * Campo de un tiempo (H-04): una sola casilla con dos partes de solo números y los dos puntos fijos
 * en el medio, [HH] : [MM]. Las reglas están en `domain/tiempos.ts`.
 */
export function CampoTiempo({
  tipo,
  etiqueta,
  value,
  onChange,
  onBlur,
  ref,
  error,
  ayuda,
  sufijo,
  readOnly,
  disabled,
}: CampoTiempoProps) {
  const id = useId()
  const horasRef = useRef<HTMLInputElement | null>(null)
  const minutosRef = useRef<HTMLInputElement | null>(null)
  const recienEnfocado = useRef(false)
  /** Se vuelve a las horas borrando: no se seleccionan. */
  const volviendoAlBorrar = useRef(false)
  const [escribiendo, setEscribiendo] = useState(false)
  // Sin dependencias: react-hook-form puede olvidar la ref al reiniciar el formulario.
  useImperativeHandle(ref, () => horasRef.current as HTMLInputElement)

  const partes = partesDeTiempo(value)
  // Fuera del campo, una hora o unos minutos imposibles se avisan sin esperar a guardar.
  const mensaje = error ?? (!escribiendo && value !== '' ? errorDeTiempo(value, tipo) : null)
  const palabras = tiempoEnPalabras(partes)
  const descripcion = [
    palabras ? `${id}-valor` : null,
    sufijo ? `${id}-sufijo` : null,
    ayuda ? `${id}-ayuda` : null,
    mensaje ? `${id}-error` : null,
  ]
    .filter(Boolean)
    .join(' ')

  /** Lo que hay ahora en las dos partes (`value` puede ir un paso atrás dentro de un evento). */
  const actuales = (): PartesDeTiempo => ({
    horas: horasRef.current?.value ?? '',
    minutos: minutosRef.current?.value ?? '',
  })

  function poner(nuevas: PartesDeTiempo) {
    if (horasRef.current) horasRef.current.value = nuevas.horas
    if (minutosRef.current) minutosRef.current.value = nuevas.minutos
    onChange(unirTiempo(nuevas))
  }

  /** Reparte un tiempo completo (pegado o rellenado) entre las dos partes. */
  function repartir(nuevas: PartesDeTiempo) {
    poner(nuevas)
    minutosRef.current?.focus()
  }

  function alEscribir(evento: ChangeEvent<HTMLInputElement>) {
    const parte = parteDe(evento.target)
    const crudo = evento.target.value
    const digitos = crudo.replace(/\D/g, '')
    const otras = { ...actuales(), [parte]: partes[parte] }

    if (SEPARADORES.some((s) => crudo.includes(s))) {
      const entero = repartirTiempo(crudo)
      if (entero?.horas && entero.minutos) return repartir(entero)
      // Un separador suelto (teclados que no avisan la tecla): de las horas pasa a los minutos.
      if (parte === 'minutos') return poner({ ...otras, minutos: digitos.slice(0, 2) })
      return repartir({ ...otras, horas: crudo.split(/[:.,]/)[0].replace(/\D/g, '') })
    }

    const topeDeDos = parte === 'minutos' || tipo === 'hora'
    if (topeDeDos && digitos.length > 2) {
      if (esUnDigitoDeMas(partes[parte], digitos)) return poner(otras)
      const entero = repartirTiempo(digitos)
      if (entero) repartir(entero)
      return
    }

    poner({ ...otras, [parte]: digitos })
    if (parte === 'horas' && tipo === 'hora' && digitos.length === 2) minutosRef.current?.focus()
  }

  function alPulsar(evento: KeyboardEvent<HTMLInputElement>) {
    if (readOnly) return
    const parte = parteDe(evento.currentTarget)
    if (parte === 'horas') {
      if (SEPARADORES.includes(evento.key) || evento.key === 'Enter') {
        evento.preventDefault()
        minutosRef.current?.focus()
      }
    } else if (SEPARADORES.includes(evento.key)) {
      evento.preventDefault()
    } else if (evento.key === 'Backspace' && evento.currentTarget.value === '') {
      evento.preventDefault()
      volviendoAlBorrar.current = true
      horasRef.current?.focus()
    }
  }

  function alPegar(evento: ClipboardEvent<HTMLInputElement>) {
    const texto = evento.clipboardData.getData('text').trim()
    // 1 o 2 dígitos se pegan tal cual en la parte donde está el cursor.
    if (/^\d{1,2}$/.test(texto)) return
    evento.preventDefault()
    const entero = repartirTiempo(texto)
    if (entero && !readOnly) repartir(entero)
  }

  function alEntrar(evento: FocusEvent<HTMLInputElement>) {
    const input = evento.target
    const valor = input.value
    setEscribiendo(true)
    if (volviendoAlBorrar.current) {
      // Cursor al final, para que cada borrado quite solo el último número.
      volviendoAlBorrar.current = false
      recienEnfocado.current = false
      input.setSelectionRange(valor.length, valor.length)
      return
    }
    input.select()
    recienEnfocado.current = valor !== ''
    // Safari de iOS puede quitar la selección después del toque: se repite si no han escrito.
    if (valor !== '') {
      requestAnimationFrame(() => {
        if (document.activeElement === input && input.value === valor) input.select()
      })
    }
  }

  function alSalir(evento: FocusEvent<HTMLInputElement>) {
    const parte = parteDe(evento.target)
    const destino = evento.relatedTarget
    const sigueEnElCampo = destino === horasRef.current || destino === minutosRef.current
    if (!readOnly) {
      const antes = actuales()
      const despues = sigueEnElCampo
        ? { ...antes, [parte]: completarParte(antes[parte]) }
        : completarTiempo(antes, tipo)
      if (unirTiempo(despues) !== unirTiempo(antes)) poner(despues)
    }
    if (!sigueEnElCampo) {
      setEscribiendo(false)
      onBlur?.()
    }
  }

  const comunes = {
    type: 'text',
    inputMode: 'numeric',
    pattern: '[0-9]*',
    autoComplete: 'off',
    'aria-describedby': descripcion || undefined,
    'aria-invalid': mensaje ? true : undefined,
    readOnly,
    disabled,
    onChange: alEscribir,
    onKeyDown: alPulsar,
    onPaste: alPegar,
    onFocus: alEntrar,
    onBlur: alSalir,
    onMouseUp: (e: MouseEvent<HTMLInputElement>) => {
      // El clic que dio el foco no debe deshacer la selección.
      if (recienEnfocado.current) e.preventDefault()
      recienEnfocado.current = false
    },
  } as const

  return (
    <div className={estilos.campo}>
      <label id={`${id}-etiqueta`} htmlFor={`${id}-horas`} className={estilos.etiqueta}>
        {etiqueta}
      </label>
      <div className={sufijo ? estilos.filaTiempo : undefined}>
        <div
          role="group"
          aria-labelledby={`${id}-etiqueta`}
          className={estilos.tiempo}
          data-invalido={mensaje ? true : undefined}
        >
          <input
            {...comunes}
            ref={horasRef}
            id={`${id}-horas`}
            data-parte="horas"
            aria-label={`${etiqueta}, horas`}
            value={partes.horas}
            className={`${estilos.parte} ${estilos.parteHoras}`}
            placeholder="HH"
          />
          <span
            className={estilos.separador}
            aria-hidden="true"
            // Tocar los dos puntos no saca del campo: lleva a los minutos.
            onMouseDown={(e) => {
              e.preventDefault()
              minutosRef.current?.focus()
            }}
          >
            :
          </span>
          <input
            {...comunes}
            ref={minutosRef}
            id={`${id}-minutos`}
            data-parte="minutos"
            aria-label={`${etiqueta}, minutos`}
            value={partes.minutos}
            className={`${estilos.parte} ${estilos.parteMinutos}`}
            placeholder="MM"
          />
        </div>
        {sufijo && (
          <span id={`${id}-sufijo`} className={estilos.sufijoTiempo}>
            {sufijo}
          </span>
        )}
      </div>
      {palabras && (
        <span id={`${id}-valor`} className={estilos.soloLector}>
          {palabras}
        </span>
      )}
      <Pie id={id} error={mensaje ?? undefined} ayuda={ayuda} />
    </div>
  )
}
