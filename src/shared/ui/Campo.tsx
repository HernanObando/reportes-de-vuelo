import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
} from 'react'
import estilos from './Campo.module.css'

interface BaseCampo {
  etiqueta: string
  /** Mensaje de error del campo; marca el control con aria-invalid. */
  error?: string
  /** Texto de ayuda bajo el control. */
  ayuda?: ReactNode
}

function idsDescripcion(id: string, error?: string, ayuda?: ReactNode) {
  const ids = [ayuda ? `${id}-ayuda` : null, error ? `${id}-error` : null].filter(Boolean)
  return ids.length ? ids.join(' ') : undefined
}

function Pie({ id, error, ayuda }: { id: string; error?: string; ayuda?: ReactNode }) {
  return (
    <>
      {ayuda && (
        <p id={`${id}-ayuda`} className={estilos.ayuda}>
          {ayuda}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={estilos.error} role="alert">
          {error}
        </p>
      )}
    </>
  )
}

export interface CampoTextoProps extends BaseCampo, InputHTMLAttributes<HTMLInputElement> {
  ref?: Ref<HTMLInputElement>
  /** Control al lado del campo (un botón); recibe el id de la etiqueta para describirse. */
  junto?: (idEtiqueta: string) => ReactNode
}

/** Campo de texto, fecha, número o correo con su etiqueta. */
export function CampoTexto({
  etiqueta,
  error,
  ayuda,
  id,
  className,
  ref,
  junto,
  ...resto
}: CampoTextoProps) {
  const generado = useId()
  const idCampo = id ?? generado
  const idEtiqueta = `${idCampo}-etiqueta`
  const control = (
    <input
      id={idCampo}
      ref={ref}
      className={estilos.control}
      aria-invalid={error ? true : undefined}
      aria-describedby={idsDescripcion(idCampo, error, ayuda)}
      {...resto}
    />
  )
  return (
    <div className={[estilos.campo, className].filter(Boolean).join(' ')}>
      <label id={idEtiqueta} htmlFor={idCampo} className={estilos.etiqueta}>
        {etiqueta}
      </label>
      {junto ? (
        <div className={estilos.conBoton}>
          {control}
          {junto(idEtiqueta)}
        </div>
      ) : (
        control
      )}
      <Pie id={idCampo} error={error} ayuda={ayuda} />
    </div>
  )
}

export interface OpcionSeleccion {
  valor: string
  etiqueta: string
}

export interface CampoSeleccionProps extends BaseCampo, SelectHTMLAttributes<HTMLSelectElement> {
  opciones: readonly OpcionSeleccion[]
  ref?: Ref<HTMLSelectElement>
}

/** Lista desplegable con su etiqueta. */
export function CampoSeleccion({
  etiqueta,
  error,
  ayuda,
  opciones,
  id,
  className,
  ref,
  ...resto
}: CampoSeleccionProps) {
  const generado = useId()
  const idCampo = id ?? generado
  return (
    <div className={[estilos.campo, className].filter(Boolean).join(' ')}>
      <label htmlFor={idCampo} className={estilos.etiqueta}>
        {etiqueta}
      </label>
      <select
        id={idCampo}
        ref={ref}
        className={estilos.control}
        aria-invalid={error ? true : undefined}
        aria-describedby={idsDescripcion(idCampo, error, ayuda)}
        {...resto}
      >
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.etiqueta}
          </option>
        ))}
      </select>
      <Pie id={idCampo} error={error} ayuda={ayuda} />
    </div>
  )
}

export interface CasillaProps
  extends Omit<BaseCampo, 'error'>, Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  ref?: Ref<HTMLInputElement>
}

/** Casilla de verificación con su etiqueta a la derecha. */
export function Casilla({ etiqueta, ayuda, id, className, ref, ...resto }: CasillaProps) {
  const generado = useId()
  const idCampo = id ?? generado
  return (
    <div className={[estilos.casilla, className].filter(Boolean).join(' ')}>
      <input
        id={idCampo}
        ref={ref}
        type="checkbox"
        aria-describedby={ayuda ? `${idCampo}-ayuda` : undefined}
        {...resto}
      />
      <label htmlFor={idCampo}>{etiqueta}</label>
      {ayuda && (
        <p id={`${idCampo}-ayuda`} className={estilos.ayuda}>
          {ayuda}
        </p>
      )}
    </div>
  )
}
