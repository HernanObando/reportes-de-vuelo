import { useReloj } from '@/shared/hooks/useReloj'
import estilos from './Layout.module.css'

/**
 * Fecha y hora local de Colombia y hora UTC en el encabezado (24 h). El lector de pantalla no lo
 * anuncia cada minuto: no es una región «en vivo».
 */
export function RelojEncabezado() {
  const { fechaLocal, horaLocal, fechaUtc, horaUtc } = useReloj()
  return (
    <div className={estilos.reloj} role="group" aria-label="Fecha y hora">
      <span className={estilos.relojBloque}>
        <span className={estilos.relojEtiqueta}>Colombia</span>
        <span className={estilos.relojValor}>
          <span className={estilos.relojFecha}>{fechaLocal}</span> <strong>{horaLocal}</strong>
        </span>
      </span>
      <span className={estilos.relojBloque}>
        <span className={estilos.relojEtiqueta}>UTC</span>
        <span className={estilos.relojValor}>
          {fechaUtc !== fechaLocal && <span className={estilos.relojFecha}>{fechaUtc} </span>}
          <strong>{horaUtc}</strong>
        </span>
      </span>
    </div>
  )
}
