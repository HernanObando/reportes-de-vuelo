import { useId, useState } from 'react'
import type { Aeropuerto } from '@/features/direccion'
import { Boton, CampoTexto } from '@/shared/ui'
import { coincideTexto } from '@/shared/utils/busqueda'
import estilos from './vuelos.module.css'

const MAXIMO_SUGERENCIAS = 8

interface CampoAeropuertoProps {
  etiqueta: string
  /** Código OACI elegido ('' = ninguno). */
  valor: string
  alCambiar: (codigo: string) => void
  /** Solo aeropuertos activos. */
  aeropuertos: readonly Aeropuerto[]
  error?: string
}

/** Elige un aeropuerto buscando por código OACI o por nombre/ciudad. */
export function CampoAeropuerto({
  etiqueta,
  valor,
  alCambiar,
  aeropuertos,
  error,
}: CampoAeropuertoProps) {
  const [busqueda, setBusqueda] = useState('')
  const idLista = useId()
  const elegido = aeropuertos.find((a) => a.codigoOaci === valor)

  if (valor !== '' && elegido) {
    return (
      <div className={estilos.aeropuertoElegido}>
        <span className={estilos.etiquetaSuelta}>{etiqueta}</span>
        <div className={estilos.filaElegida}>
          <strong>{elegido.codigoOaci}</strong>
          <span>{elegido.descripcion}</span>
          <Boton
            variante="texto"
            tamano="pequeno"
            aria-label={`Cambiar ${etiqueta.toLowerCase()}`}
            onClick={() => {
              alCambiar('')
              setBusqueda('')
            }}
          >
            Cambiar
          </Boton>
        </div>
      </div>
    )
  }

  const sugerencias = aeropuertos
    .filter((a) => coincideTexto(busqueda, a.codigoOaci, a.descripcion))
    .slice(0, MAXIMO_SUGERENCIAS)

  return (
    <div className={estilos.aeropuerto}>
      <CampoTexto
        etiqueta={etiqueta}
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        placeholder="Código o nombre (ej. SKAR, Armenia)"
        autoComplete="off"
        error={error}
        aria-controls={idLista}
      />
      <ul id={idLista} className={estilos.sugerencias} aria-label={`Opciones de ${etiqueta}`}>
        {sugerencias.length === 0 ? (
          <li className={estilos.sinSugerencias}>Ningún aeropuerto activo coincide.</li>
        ) : (
          sugerencias.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                className={estilos.sugerencia}
                onClick={() => {
                  alCambiar(a.codigoOaci)
                  setBusqueda('')
                }}
              >
                <strong>{a.codigoOaci}</strong> {a.descripcion}
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  )
}
