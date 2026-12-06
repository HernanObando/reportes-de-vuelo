import { useId } from 'react'
import type { Aeropuerto } from '@/features/direccion'
import { CampoTexto } from '@/shared/ui'

interface CampoAeropuertoProps {
  etiqueta: string
  /** Código OACI escrito. */
  valor: string
  alCambiar: (codigo: string) => void
  /** Aeropuertos activos: solo sugerencias; se puede escribir cualquier código. */
  aeropuertos: readonly Aeropuerto[]
  error?: string
}

/**
 * Código OACI de 4 letras escrito a mano (Mejoras 1). Pasa a mayúsculas al escribir; si el aeropuerto
 * no existe se crea al guardar el vuelo. Las sugerencias son un `datalist` nativo: no limitan lo que
 * se puede escribir.
 */
export function CampoAeropuerto({
  etiqueta,
  valor,
  alCambiar,
  aeropuertos,
  error,
}: CampoAeropuertoProps) {
  const idLista = useId()
  return (
    <>
      <CampoTexto
        etiqueta={etiqueta}
        value={valor}
        onChange={(e) => alCambiar(e.target.value.toUpperCase())}
        placeholder="Código OACI (ej. SKAR)"
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        maxLength={4}
        list={idLista}
        error={error}
      />
      <datalist id={idLista}>
        {aeropuertos.map((a) => (
          <option key={a.id} value={a.codigoOaci}>
            {a.descripcion}
          </option>
        ))}
      </datalist>
    </>
  )
}
