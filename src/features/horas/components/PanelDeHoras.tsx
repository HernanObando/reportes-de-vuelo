import { useMemo, useState } from 'react'
import { PERIODOS, type PeriodoLimite } from '@/domain/limites'
import { rangosDePeriodos } from '@/domain/panelHoras'
import { formatearDuracion } from '@/domain/tiempos'
import {
  BarraProgreso,
  CampoSeleccion,
  EstadoVacio,
  InsigniaAlerta,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { usePanelDeHoras, useTiempoPorAeronave } from '../hooks/useCalculosDeHoras'
import type { DatosDeHoras, TripulanteDeHoras } from '../types'
import {
  ETIQUETA_PERIODO,
  nombreDelMes,
  textoEstado,
  textoNivel,
  textoRango,
  textoUso,
} from './formato'
import estilos from './horas.module.css'

interface PanelDeHorasProps {
  tripulante: TripulanteDeHoras
  /** Fecha de referencia válida "AAAA-MM-DD". */
  referencia: string
  datos: DatosDeHoras
  /** Matrícula de cada aeronave por id. */
  matriculas: ReadonlyMap<string, string>
}

const OPCIONES_PERIODO = PERIODOS.map((p) => ({ valor: p, etiqueta: ETIQUETA_PERIODO[p] }))
const CLASE_METRO = { verde: '', ambar: estilos.metroAmbar, rojo: estilos.metroRojo } as const

/** Horas de un tripulante: periodos con sus límites, historial del año y tiempo por aeronave. */
export function PanelDeHoras({ tripulante, referencia, datos, matriculas }: PanelDeHorasProps) {
  const panel = usePanelDeHoras(datos, tripulante.id, referencia)
  const rangos = useMemo(() => rangosDePeriodos(referencia), [referencia])
  const [periodoAeronave, setPeriodoAeronave] = useState<PeriodoLimite>('mes')
  const porAeronave = useTiempoPorAeronave(datos, tripulante.id, periodoAeronave, referencia)
  const anio = referencia.slice(0, 4)
  const evaluacionAnio = panel.evaluaciones[PERIODOS.indexOf('anio')]

  return (
    <>
      <Tarjeta titulo={`Horas de ${tripulante.nombre}`}>
        <p className={estilos.nivel}>
          <strong>Nivel de fatiga general (el límite más exigido):</strong>
          <InsigniaAlerta nivel={panel.nivel.estado}>{textoNivel(panel.nivel)}</InsigniaAlerta>
        </p>
        <ul className={estilos.metros} aria-label="Horas por periodo">
          {panel.evaluaciones.map((e) => (
            <li key={e.periodo} className={`${estilos.metro} ${CLASE_METRO[e.estado]}`}>
              <div className={estilos.metroCabeza}>
                <span className={estilos.periodo}>{ETIQUETA_PERIODO[e.periodo]}</span>
                <span className={estilos.cifras}>
                  {formatearDuracion(e.usadoMin)} · Límite: {e.limiteMin / 60} h
                </span>
              </div>
              <span className={estilos.pequeno}>{textoRango(rangos[e.periodo])}</span>
              <BarraProgreso
                etiqueta={ETIQUETA_PERIODO[e.periodo]}
                valor={e.usadoMin}
                maximo={e.limiteMin}
                nivel={e.estado}
                textoValor={textoUso(e)}
              />
              <InsigniaAlerta nivel={e.estado}>{textoEstado(e)}</InsigniaAlerta>
            </li>
          ))}
        </ul>
        <p className={estilos.nota}>
          Tiempo de encendido a apagado, como piloto o copiloto. Trimestre: tres meses seguidos que
          terminan en el mes de la fecha. Incluye los vuelos externos (por fuera de la compañía) y
          las horas importadas de Excel en los meses sin vuelos de la compañía registrados.
        </p>
      </Tarjeta>

      <Tarjeta titulo={`Historial del año ${anio}`}>
        <Tabla etiqueta={`Horas por mes de ${anio}`}>
          <thead>
            <tr>
              <th scope="col">Mes</th>
              <th scope="col" className={estilos.numero}>
                Horas
              </th>
              <th scope="col">Frente al límite del mes (90 h)</th>
              <th scope="col">Estado</th>
              <th scope="col" className={estilos.numero}>
                Trimestre móvil (3 meses)
              </th>
              <th scope="col">Frente al límite del trimestre (270 h)</th>
              <th scope="col">Estado del trimestre</th>
            </tr>
          </thead>
          <tbody>
            {panel.meses.map((m) => (
              <tr key={m.mes}>
                <th scope="row">{nombreDelMes(m.mes)}</th>
                <td className={estilos.numero}>{formatearDuracion(m.minutos)}</td>
                <td className={estilos.celdaBarra}>
                  <BarraProgreso
                    etiqueta={`${nombreDelMes(m.mes)} ${anio}`}
                    valor={m.minutos}
                    maximo={m.evaluacion.limiteMin}
                    nivel={m.evaluacion.estado}
                    textoValor={textoUso(m.evaluacion)}
                  />
                </td>
                <td>
                  <InsigniaAlerta nivel={m.evaluacion.estado}>
                    {textoEstado(m.evaluacion)}
                  </InsigniaAlerta>
                </td>
                <td className={estilos.numero}>{formatearDuracion(m.trimestreMin)}</td>
                <td className={estilos.celdaBarra}>
                  <BarraProgreso
                    etiqueta={`Trimestre que termina en ${nombreDelMes(m.mes)} ${anio}`}
                    valor={m.trimestreMin}
                    maximo={m.evaluacionTrimestre.limiteMin}
                    nivel={m.evaluacionTrimestre.estado}
                    textoValor={textoUso(m.evaluacionTrimestre)}
                  />
                </td>
                <td>
                  <InsigniaAlerta nivel={m.evaluacionTrimestre.estado}>
                    {textoEstado(m.evaluacionTrimestre)}
                  </InsigniaAlerta>
                </td>
              </tr>
            ))}
            <tr className={estilos.total}>
              <th scope="row">Total del año</th>
              <td className={estilos.numero}>{formatearDuracion(evaluacionAnio.usadoMin)}</td>
              <td className={estilos.celdaBarra}>
                <BarraProgreso
                  etiqueta={`Año ${anio}`}
                  valor={evaluacionAnio.usadoMin}
                  maximo={evaluacionAnio.limiteMin}
                  nivel={evaluacionAnio.estado}
                  textoValor={textoUso(evaluacionAnio)}
                />
              </td>
              <td>
                <InsigniaAlerta nivel={evaluacionAnio.estado}>
                  {textoEstado(evaluacionAnio)}
                </InsigniaAlerta>
              </td>
              <td colSpan={3}>El trimestre móvil se mide mes a mes.</td>
            </tr>
          </tbody>
        </Tabla>
        <h3>Días de {nombreDelMes(referencia.slice(0, 7))} sobre 9 h</h3>
        {panel.diasSobreLimite.length === 0 ? (
          <p className={estilos.nota}>Ningún día del mes pasó de 9 h.</p>
        ) : (
          <ul className={estilos.dias}>
            {panel.diasSobreLimite.map((d) => (
              <li key={d.fecha}>
                {fechaParaMostrar(d.fecha)}: {formatearDuracion(d.minutos)} h (límite 9 h)
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <Tarjeta titulo="Tiempo por aeronave">
        <div className={estilos.controles}>
          <CampoSeleccion
            etiqueta="Periodo"
            opciones={OPCIONES_PERIODO}
            value={periodoAeronave}
            onChange={(e) => setPeriodoAeronave(e.target.value as PeriodoLimite)}
            ayuda={textoRango(rangos[periodoAeronave])}
          />
        </div>
        {porAeronave.filas.length === 0 ? (
          <EstadoVacio titulo="Sin vuelos en este periodo" />
        ) : (
          <Tabla etiqueta="Tiempo volado por aeronave">
            <thead>
              <tr>
                <th scope="col">Aeronave</th>
                <th scope="col" className={estilos.numero}>
                  Tiempo total
                </th>
                <th scope="col" className={estilos.numero}>
                  Tiempo de vuelo
                </th>
              </tr>
            </thead>
            <tbody>
              {porAeronave.filas.map((f) => (
                <tr key={f.aeronaveId ?? `externo-${f.matriculaExterna ?? 'importadas'}`}>
                  <th scope="row">
                    {f.matriculaExterna !== null
                      ? `${f.matriculaExterna} (externo)`
                      : f.aeronaveId === null
                        ? 'Importadas de Excel (sin aeronave)'
                        : (matriculas.get(f.aeronaveId) ?? 'Aeronave desconocida')}
                  </th>
                  <td className={estilos.numero}>{formatearDuracion(f.totalMin)}</td>
                  <td className={estilos.numero}>
                    {f.vueloMin === null ? '—' : formatearDuracion(f.vueloMin)}
                  </td>
                </tr>
              ))}
              <tr className={estilos.total}>
                <th scope="row">Total</th>
                <td className={estilos.numero}>{formatearDuracion(porAeronave.totalMin)}</td>
                <td className={estilos.numero}>{formatearDuracion(porAeronave.vueloMin)}</td>
              </tr>
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </>
  )
}
