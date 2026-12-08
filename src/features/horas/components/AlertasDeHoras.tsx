import { Link } from 'react-router-dom'
import { useHoy } from '@/shared/hooks/useHoy'
import { Cargando, InsigniaAlerta, MensajeError, Tarjeta } from '@/shared/ui'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useAlertasDeHoras } from '../hooks/useAlertasDeHoras'
import { ETIQUETA_PERIODO, PALABRA_ESTADO, textoUso } from './formato'
import estilos from './horas.module.css'

/**
 * Aviso de Dirección: pilotos y copilotos activos con algún límite en ámbar o rojo hoy, con un
 * enlace al panel de horas de cada uno (Fase 9.2b, paridad F6).
 */
export function AlertasDeHoras() {
  const hoy = useHoy()
  const { alertas, cargando, error, reintentar } = useAlertasDeHoras(hoy)

  let contenido
  if (error) {
    contenido = <MensajeError mensaje={mensajeDeError(error)} alReintentar={reintentar} />
  } else if (cargando) {
    contenido = <Cargando />
  } else if (alertas.length === 0) {
    contenido = (
      <p className={estilos.sinAlertas}>
        Sin alertas: nadie llega al 50 % de ninguno de sus límites.
      </p>
    )
  } else {
    contenido = (
      <ul className={estilos.alertas}>
        {alertas.map((a) => (
          <li key={a.tripulanteId} className={estilos.alerta} data-estado={a.estado}>
            <InsigniaAlerta nivel={a.estado}>{PALABRA_ESTADO[a.estado]}</InsigniaAlerta>
            <Link to={`/horas?tripulante=${a.tripulanteId}&fecha=${hoy}`}>{a.nombre}</Link>
            <span className={estilos.detalleAlerta}>
              {a.limites.map((l) => `${ETIQUETA_PERIODO[l.periodo]}: ${textoUso(l)}`).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <Tarjeta titulo="Alertas de horas">
      <p className={estilos.notaAlertas}>
        A hoy, {fechaParaMostrar(hoy)}: límites de día, quincena, mes, trimestre y año.
      </p>
      {contenido}
    </Tarjeta>
  )
}
