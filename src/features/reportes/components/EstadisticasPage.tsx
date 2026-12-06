import { useState } from 'react'
import { Link } from 'react-router-dom'
import { maximoDeSerie } from '@/domain/estadisticas'
import type { FilaDeEstadistica } from '@/domain/cartas'
import { formatearDuracion } from '@/domain/tiempos'
import { useHoy } from '@/shared/hooks/useHoy'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  BarraProgreso,
  Cargando,
  CampoTexto,
  EstadoVacio,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { useEstadisticas, type ResumenDelMes } from '../hooks/useEstadisticas'
import { mesCorto, numeroParaMostrar, tituloDelMes } from './formato'
import estilos from './reportes.module.css'

const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/

function Indicador({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className={estilos.indicador}>
      <dt>{titulo}</dt>
      <dd>{valor}</dd>
    </div>
  )
}

function TablaDeFilas({
  etiqueta,
  primera,
  filas,
}: {
  etiqueta: string
  primera: string
  filas: readonly FilaDeEstadistica[]
}) {
  if (filas.length === 0) return <EstadoVacio titulo="Sin vuelos en este mes." />
  return (
    <Tabla etiqueta={etiqueta}>
      <thead>
        <tr>
          <th scope="col">{primera}</th>
          <th scope="col">Vuelos</th>
          <th scope="col">Tiempo total</th>
          <th scope="col">Tiempo de vuelo</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.nombre}>
            <th scope="row">{f.nombre}</th>
            <td className={estilos.numero}>{f.vuelos}</td>
            <td className={estilos.numero}>{formatearDuracion(f.tiempoTotalMin)}</td>
            <td className={estilos.numero}>{formatearDuracion(f.tiempoVueloMin)}</td>
          </tr>
        ))}
      </tbody>
    </Tabla>
  )
}

function textoDeCombustible({ tanqueado }: ResumenDelMes): string {
  const { galones, libras } = tanqueado.total
  return `${numeroParaMostrar(galones, 1)} gal · ${numeroParaMostrar(libras, 1)} lb`
}

function Resumen({ resumen, anioMes }: { resumen: ResumenDelMes; anioMes: string }) {
  const { estadistica: e, tanqueado, detalle, comparacion } = resumen
  const titulo = tituloDelMes(anioMes)
  const maximo = maximoDeSerie(comparacion.map((m) => m.tiempoTotalMin))
  return (
    <>
      <Tarjeta titulo={`Indicadores · ${titulo}`}>
        <dl className={estilos.indicadores}>
          <Indicador titulo="Vuelos" valor={String(e.vuelos)} />
          <Indicador titulo="Tiempo total" valor={formatearDuracion(e.tiempoTotalMin)} />
          <Indicador titulo="Tiempo de vuelo" valor={formatearDuracion(e.tiempoVueloMin)} />
          <Indicador titulo="Visual" valor={formatearDuracion(e.tiempoVisualMin)} />
          <Indicador titulo="Instrumentos" valor={formatearDuracion(e.tiempoInstrumentosMin)} />
          <Indicador titulo="Combustible tanqueado" valor={textoDeCombustible(resumen)} />
        </dl>
        {tanqueado.vuelosEnGalonesSinTipo > 0 && (
          <p className={estilos.nota}>
            {tanqueado.vuelosEnGalonesSinTipo} vuelo(s) tanquearon en galones sin tipo de
            combustible: no se suman.
          </p>
        )}
      </Tarjeta>

      <Tarjeta titulo="Por aeronave">
        <TablaDeFilas
          etiqueta="Estadística por aeronave"
          primera="Aeronave"
          filas={e.porAeronave}
        />
      </Tarjeta>

      <Tarjeta titulo="Por tipo de vuelo">
        <TablaDeFilas
          etiqueta="Estadística por tipo de vuelo"
          primera="Tipo de vuelo"
          filas={e.porTipoDeVuelo}
        />
      </Tarjeta>

      <Tarjeta titulo={`Detalle · ${titulo}`}>
        <p className={estilos.nota}>
          Horas en tiempo total (encendido a apagado). Quincena 1: días 1 a 15; quincena 2: del 16 a
          fin de mes.
        </p>
        {detalle.length === 0 ? (
          <EstadoVacio titulo="Ningún tripulante tiene horas en este mes." />
        ) : (
          <Tabla etiqueta="Detalle del mes por tripulante">
            <thead>
              <tr>
                <th scope="col">Piloto</th>
                <th scope="col">Quincena 1</th>
                <th scope="col">Quincena 2</th>
                <th scope="col">Mes</th>
                <th scope="col">Vuelos</th>
                <th scope="col">Días de vuelo</th>
              </tr>
            </thead>
            <tbody>
              {detalle.map((f) => (
                <tr key={f.id}>
                  <th scope="row">{f.nombre}</th>
                  <td className={estilos.numero}>{formatearDuracion(f.quincena1Min)}</td>
                  <td className={estilos.numero}>{formatearDuracion(f.quincena2Min)}</td>
                  <td className={estilos.numero}>{formatearDuracion(f.mesMin)}</td>
                  <td className={estilos.numero}>{f.vuelos}</td>
                  <td className={estilos.numero}>{f.diasDeVuelo}</td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>

      <Tarjeta titulo="Últimos 12 meses">
        <p className={estilos.nota}>
          Los 12 meses que terminan en {titulo.toLowerCase()}. La barra mide el tiempo total contra
          el mes de más horas.
        </p>
        <Tabla etiqueta="Comparación de los últimos 12 meses">
          <thead>
            <tr>
              <th scope="col">Mes</th>
              <th scope="col">Vuelos</th>
              <th scope="col">Tiempo total</th>
              <th scope="col">Tiempo de vuelo</th>
              <th scope="col">Tiempo total (barra)</th>
            </tr>
          </thead>
          <tbody>
            {comparacion.map((m) => (
              <tr key={m.anioMes}>
                <th scope="row">{mesCorto(m.anioMes)}</th>
                <td className={estilos.numero}>{m.vuelos}</td>
                <td className={estilos.numero}>{formatearDuracion(m.tiempoTotalMin)}</td>
                <td className={estilos.numero}>{formatearDuracion(m.tiempoVueloMin)}</td>
                <td className={estilos.barra}>
                  <BarraProgreso
                    etiqueta={`Tiempo total de ${mesCorto(m.anioMes)}`}
                    valor={m.tiempoTotalMin}
                    maximo={maximo}
                    nivel="neutro"
                    textoValor={formatearDuracion(m.tiempoTotalMin)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      </Tarjeta>
    </>
  )
}

/**
 * Dirección → Aerocivil → Estadísticas (Fase 8.1, director y admin): indicadores del mes, tablas
 * por aeronave y tipo de vuelo, «Detalle · mes» por tripulante y comparación de 12 meses.
 */
export function EstadisticasPage() {
  const hoy = useHoy()
  const [mes, setMes] = useState(hoy.slice(0, 7))
  const valido = MES_VALIDO.test(mes)
  const { consulta, resumen } = useEstadisticas(mes, valido)
  return (
    <>
      <Tarjeta titulo="Estadísticas">
        <div className={estilos.mes}>
          <CampoTexto
            etiqueta="Mes"
            type="month"
            value={mes}
            onChange={(e) => setMes(e.target.value)}
            error={valido ? undefined : 'Elige un mes.'}
          />
        </div>
        <p className={estilos.nota}>
          Las cifras son las de la carta estadística mensual. Los reportes ya generados de cada mes
          están en <Link to="/direccion/aerocivil/reportes">Reportes → Archivo de reportes</Link>.
        </p>
      </Tarjeta>
      {valido && consulta.isPending && <Cargando texto="Calculando las estadísticas…" />}
      {valido && consulta.isError && (
        <MensajeError
          titulo="No se pudieron cargar las estadísticas"
          mensaje={mensajeDeError(consulta.error)}
          alReintentar={() => void consulta.refetch()}
        />
      )}
      {valido && resumen && <Resumen resumen={resumen} anioMes={mes} />}
    </>
  )
}
