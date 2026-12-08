import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { esFechaValida } from '@/domain/horas'
import { formatearDuracion } from '@/domain/tiempos'
import { useHoy } from '@/shared/hooks/useHoy'
import { CampoTexto, Cargando, MensajeError, Tarjeta } from '@/shared/ui'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useResumenDelMes } from '../hooks/useResumenDelMes'
import estilos from './horas.module.css'

function Indicador({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className={estilos.indicador}>
      <dt>{titulo}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/**
 * Fila de indicadores del mes, arriba del tablero de operaciones (Fase 9.2b, paridad F1).
 */
export function ResumenDelMes() {
  const hoy = useHoy()
  const [mesEscrito, setMesEscrito] = useState(hoy.slice(0, 7))
  const mes = esFechaValida(`${mesEscrito}-01`) ? mesEscrito : null
  const { resumen, corte, error, reintentar } = useResumenDelMes(mes, hoy)

  let contenido
  if (error) {
    contenido = <MensajeError mensaje={mensajeDeError(error)} alReintentar={reintentar} />
  } else if (!mes || !corte) {
    contenido = null
  } else if (!resumen) {
    contenido = <Cargando />
  } else {
    contenido = (
      <>
        <dl className={estilos.indicadores}>
          <Indicador titulo="Vuelos">{resumen.vuelos}</Indicador>
          <Indicador titulo="Tiempo total">{formatearDuracion(resumen.tiempoTotalMin)}</Indicador>
          <Indicador titulo="Tiempo de vuelo">
            {formatearDuracion(resumen.tiempoVueloMin)}
          </Indicador>
          <Indicador titulo="Tripulantes en ámbar / rojo">
            <Link to={`/direccion/horas?fecha=${corte}`}>
              {resumen.tripulantes.ambar} / {resumen.tripulantes.rojo}
            </Link>
          </Indicador>
          <Indicador titulo="Aeronaves: servicio próximo / vencido">
            <Link to="/mantenimiento">
              {resumen.aeronaves.proximo} / {resumen.aeronaves.vencido}
            </Link>
          </Indicador>
        </dl>
        <p className={estilos.nota}>
          Tripulantes que llegaron a ámbar o rojo en algún día del mes, hasta el{' '}
          {fechaParaMostrar(corte)}. Las aeronaves muestran su estado de hoy.
        </p>
      </>
    )
  }

  return (
    <Tarjeta titulo="Indicadores del mes">
      <div className={estilos.controles}>
        <CampoTexto
          etiqueta="Mes de los indicadores"
          type="month"
          value={mesEscrito}
          onChange={(e) => setMesEscrito(e.target.value)}
          error={mes ? undefined : 'Elige un mes.'}
        />
      </div>
      {contenido}
    </Tarjeta>
  )
}
