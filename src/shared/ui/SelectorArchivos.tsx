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
  /** Un solo archivo: elegir otro reemplaza al anterior (por ejemplo, un certificado). */
  unSolo?: boolean
  /** La ayuda dice «Obligatorio.» en lugar de «Opcional.». */
  obligatorio?: boolean
  /** Mensaje de error del campo (por ejemplo, falta el archivo obligatorio). */
  error?: string
}

/**
 * Documentos adjuntos: varios PDF, JPG o PNG de máximo 10 MB (o uno solo con `unSolo`). Valida
 * al elegirlos.
 */
export function SelectorArchivos({
  etiqueta,
  archivos,
  alCambiar,
  rechazados,
  alRechazar,
  unSolo = false,
  obligatorio = false,
  error,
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
    if (nuevos.length > 0) alCambiar(unSolo ? nuevos.slice(0, 1) : [...archivos, ...nuevos])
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
        multiple={!unSolo}
        accept={ACEPTA_ARCHIVOS}
        onChange={(e) => alElegir(e.target.files)}
        aria-describedby={error ? `${id}-ayuda ${id}-error` : `${id}-ayuda`}
        aria-invalid={error ? true : undefined}
      />
      <p id={`${id}-ayuda`} className={estilos.ayuda}>
        {AYUDA_ARCHIVOS} {obligatorio ? 'Obligatorio.' : 'Opcional.'}
      </p>
      {error && (
        <p id={`${id}-error`} className={estilos.errores} role="alert">
          {error}
        </p>
      )}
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
