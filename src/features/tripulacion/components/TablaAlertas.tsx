import { Link } from 'react-router-dom'
import type { AlertaVencimiento } from '@/domain/vencimientos'
import { Tabla } from '@/shared/ui'
import { ETIQUETA_CARGO } from '../types'
import { InsigniaVencimiento } from './InsigniaVencimiento'

interface TablaAlertasProps {
  alertas: readonly AlertaVencimiento[]
  hoy: string
  /** Ruta de la ficha de cada tripulante; sin ella el nombre no es enlace. */
  rutaFicha?: (tripulanteId: string) => string
}

/** Alertas de vencimiento (rojos primero, como las entrega src/domain). */
export function TablaAlertas({ alertas, hoy, rutaFicha }: TablaAlertasProps) {
  return (
    <Tabla etiqueta="Alertas de vencimiento">
      <thead>
        <tr>
          <th scope="col">Tripulante</th>
          <th scope="col">Cargo</th>
          <th scope="col">Ítem</th>
          <th scope="col">Vencimiento</th>
        </tr>
      </thead>
      <tbody>
        {alertas.map((a, i) => (
          <tr key={`${a.tripulanteId}-${i}`}>
            <td>{rutaFicha ? <Link to={rutaFicha(a.tripulanteId)}>{a.nombre}</Link> : a.nombre}</td>
            <td>{ETIQUETA_CARGO[a.cargo]}</td>
            <td>{a.etiqueta}</td>
            <td>
              <InsigniaVencimiento vence={a.vence} hoy={hoy} tipo={a.certificado.tipo} />
            </td>
          </tr>
        ))}
      </tbody>
    </Tabla>
  )
}
