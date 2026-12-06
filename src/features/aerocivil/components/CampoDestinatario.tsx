import { useId } from 'react'
import estilos from './aerocivil.module.css'

/** Destinatario de una carta: un renglón por línea (nombre, cargo, entidad…). */
export function CampoDestinatario({
  valor,
  alCambiar,
  ayuda,
}: {
  valor: string
  alCambiar: (valor: string) => void
  ayuda: string
}) {
  const id = useId()
  return (
    <div className={estilos.destinatario}>
      <label htmlFor={id} className={estilos.etiquetaCampo}>
        Destinatario
      </label>
      <textarea
        id={id}
        className={estilos.area}
        rows={3}
        value={valor}
        onChange={(e) => alCambiar(e.target.value)}
        aria-describedby={`${id}-ayuda`}
      />
      <p id={`${id}-ayuda`} className={estilos.descripcion}>
        {ayuda}
      </p>
    </div>
  )
}
