import type { NivelAlerta } from './InsigniaAlerta'
import estilos from './BarraProgreso.module.css'

interface BarraProgresoProps {
  /** Qué mide la barra (nombre accesible), por ejemplo "Mes". */
  etiqueta: string
  valor: number
  /** Valor con el que la barra está llena (el límite). Mayor que 0. */
  maximo: number
  nivel: NivelAlerta
  /** Lectura para lectores de pantalla, por ejemplo "45:00 de 90:00 (50 %)". */
  textoValor: string
}

/**
 * Barra de progreso hecha solo con CSS. El color nunca es lo único que informa: la barra
 * se acompaña siempre de un texto (la insignia o el valor) y expone su valor como texto.
 * Si el valor pasa del máximo, la barra queda llena.
 */
export function BarraProgreso({ etiqueta, valor, maximo, nivel, textoValor }: BarraProgresoProps) {
  const porcentaje = Math.min(100, Math.max(0, (valor / maximo) * 100))
  return (
    <div
      className={estilos.pista}
      role="progressbar"
      aria-label={etiqueta}
      aria-valuemin={0}
      aria-valuemax={maximo}
      aria-valuenow={Math.min(Math.max(valor, 0), maximo)}
      aria-valuetext={textoValor}
    >
      <div
        className={`${estilos.relleno} ${estilos[nivel]}`}
        style={{ width: `${porcentaje}%` }}
        data-nivel={nivel}
      />
    </div>
  )
}
