import { useId, useRef } from 'react'
import {
  ACEPTA_ARCHIVOS,
  AYUDA_ARCHIVOS,
  MENSAJE_ARCHIVO_GRANDE,
  MENSAJE_TIPO_NO_PERMITIDO,
  problemaDeArchivo,
} from '@/shared/utils/archivos'
import { Boton } from './Boton'
import estilos from './SelectorArchivos.module.css'

interface SelectorArchivosProps {
  /** Texto de la etiqueta, por ejemplo "Documentos del vuelo". */
  etiqueta: string
  archivos: readonly File[]
  alCambiar: (archivos: File[]) => void
  /** Avisos de archivos rechazados (tipo o tamaño), junto al selector. */
  rechazados: readonly string[]
  alRechazar: (mensajes: string[]) => void
}

/** Documentos adjuntos: varios PDF, JPG o PNG de máximo 10 MB. Valida al elegirlos. */
export function SelectorArchivos({
  etiqueta,
  archivos,
  alCambiar,
  rechazados,
  alRechazar,
}: SelectorArchivosProps) {
  const id = useId()
  const entrada = useRef<HTMLInputElement>(null)

  const alElegir = (lista: FileList | null) => {
    const nuevos: File[] = []
    const mensajes: string[] = []
    for (const archivo of Array.from(lista ?? [])) {
      const problema = problemaDeArchivo(archivo)
      if (problema === 'tipo') mensajes.push(`${archivo.name}: ${MENSAJE_TIPO_NO_PERMITIDO}`)
      else if (problema === 'tamano') mensajes.push(`${archivo.name}: ${MENSAJE_ARCHIVO_GRANDE}`)
      else nuevos.push(archivo)
    }
    alRechazar(mensajes)
    if (nuevos.length > 0) alCambiar([...archivos, ...nuevos])
    if (entrada.current) entrada.current.value = ''
  }

  return (
    <div>
      <label htmlFor={id} className={estilos.etiqueta}>
        {etiqueta}
      </label>
      <input
        id={id}
        ref={entrada}
        type="file"
        multiple
        accept={ACEPTA_ARCHIVOS}
        onChange={(e) => alElegir(e.target.files)}
        aria-describedby={`${id}-ayuda`}
      />
      <p id={`${id}-ayuda`} className={estilos.ayuda}>
        {AYUDA_ARCHIVOS} Opcional.
      </p>
      {rechazados.length > 0 && (
        <ul className={estilos.errores} role="alert">
          {rechazados.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      {archivos.length > 0 && (
        <ul className={estilos.lista} aria-label="Archivos para adjuntar">
          {archivos.map((a, i) => (
            <li key={`${a.name}-${i}`}>
              <span>{a.name}</span>
              <Boton
                variante="texto"
                tamano="pequeno"
                aria-label={`Quitar ${a.name}`}
                onClick={() => alCambiar(archivos.filter((_, j) => j !== i))}
              >
                Quitar
              </Boton>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
