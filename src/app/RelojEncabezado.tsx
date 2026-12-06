import { Globe, MapPin } from 'lucide-react'
import { useReloj } from '@/shared/hooks/useReloj'
import estilos from './Layout.module.css'

/**
 * Reloj del encabezado, estilo aviación, en tres bloques: fecha de Colombia, hora de Colombia
 * (COL, UTC−5) y hora UTC (Z, Zulu), en 24 h y con números de ancho fijo. Lo visual va oculto a los
 * lectores de pantalla, que leen el texto completo; no es una región «en vivo» (no interrumpe).
 */
export function RelojEncabezado() {
  const { fechaCorta, fechaLarga, horaLocal, horaUtc, diaUtcDistinto } = useReloj()
  return (
    <div className={estilos.reloj} role="group" aria-label="Fecha y hora">
      <span className={estilos.relojBloque}>
        <span aria-hidden="true">{fechaCorta}</span>
        <span className="solo-lector">Fecha {fechaLarga}</span>
      </span>
      <span className={estilos.relojBloque}>
        <MapPin className={estilos.relojIcono} size={14} aria-hidden="true" />
        <span aria-hidden="true">
          <span className={estilos.relojEtiqueta}>COL</span>{' '}
          <strong className={estilos.relojHora}>{horaLocal}</strong>{' '}
          <span className={estilos.relojNota}>(UTC−5)</span>
        </span>
        <span className="solo-lector">Hora de Colombia {horaLocal}</span>
      </span>
      <span className={estilos.relojBloque}>
        <Globe className={estilos.relojIcono} size={14} aria-hidden="true" />
        <span aria-hidden="true">
          <span className={estilos.relojEtiqueta}>UTC</span>{' '}
          <strong className={estilos.relojHora}>{horaUtc}</strong>{' '}
          <span className={estilos.relojEtiqueta}>Z</span>
          {diaUtcDistinto && <span className={estilos.relojNota}> ({diaUtcDistinto})</span>}
        </span>
        <span className="solo-lector">
          Hora UTC {horaUtc}
          {diaUtcDistinto && ` del ${diaUtcDistinto}`}
        </span>
      </span>
    </div>
  )
}
