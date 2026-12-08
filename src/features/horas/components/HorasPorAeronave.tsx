import { useMemo, useState } from 'react'
import { PERIODOS, type PeriodoLimite } from '@/domain/limites'
import { pilotosPorAeronave, rangosDePeriodos, tiempoDeLaFlota } from '@/domain/panelHoras'
import { formatearDuracion } from '@/domain/tiempos'
import { useAeronaves } from '@/features/mantenimiento'
import { CampoSeleccion, Cargando, EstadoVacio, MensajeError, Tabla, Tarjeta } from '@/shared/ui'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { ETIQUETA_PERIODO } from './formato'
import estilos from './horas.module.css'
import type { DatosDeHoras, TripulanteDeHoras } from '../types'

interface Props {
  tripulantes: readonly TripulanteDeHoras[]
  datos: DatosDeHoras
  referencia: string
}

/**
 * Horas por aeronave de Dirección (Fase 9.2b, paridad F7): totales de la flota en el periodo
 * y tabla piloto × aeronave, a la misma fecha de referencia del control de horas.
 */
export function HorasPorAeronave({ tripulantes, datos, referencia }: Props) {
  const [periodo, setPeriodo] = useState<PeriodoLimite>('mes')
  const aeronaves = useAeronaves()
  const flota = useMemo(
    () => tiempoDeLaFlota(datos.vuelos, periodo, referencia),
    [datos, periodo, referencia],
  )
  const pilotos = useMemo(
    () => pilotosPorAeronave(tripulantes, datos.vuelos, datos.importadas, periodo, referencia),
    [tripulantes, datos, periodo, referencia],
  )

  const { desde, hasta } = rangosDePeriodos(referencia)[periodo]
  const matricula = (id: string) => aeronaves.data?.find((a) => a.id === id)?.matricula ?? '—'
  const conImportado = pilotos.some((p) => p.importadoMin > 0)

  let contenido
  if (aeronaves.error) {
    contenido = (
      <MensajeError
        mensaje={mensajeDeError(aeronaves.error)}
        alReintentar={() => void aeronaves.refetch()}
      />
    )
  } else if (!aeronaves.data) {
    contenido = <Cargando />
  } else if (flota.filas.length === 0 && pilotos.length === 0) {
    contenido = <EstadoVacio titulo="Sin horas en este periodo" />
  } else {
    contenido = (
      <>
        {flota.filas.length > 0 && (
          <Tabla etiqueta="Tiempo de la flota por aeronave">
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
              {flota.filas.map((f) => (
                <tr key={f.aeronaveId}>
                  <th scope="row">{matricula(f.aeronaveId)}</th>
                  <td className={estilos.numero}>{formatearDuracion(f.totalMin)}</td>
                  <td className={estilos.numero}>{formatearDuracion(f.vueloMin)}</td>
                </tr>
              ))}
              <tr className={estilos.total}>
                <td>Total de la flota</td>
                <td className={estilos.numero}>{formatearDuracion(flota.totalMin)}</td>
                <td className={estilos.numero}>{formatearDuracion(flota.vueloMin)}</td>
              </tr>
            </tbody>
          </Tabla>
        )}
        {pilotos.length > 0 && (
          <>
            <h3 className={estilos.subtitulo}>Piloto por aeronave (tiempo total)</h3>
            <Tabla etiqueta="Tiempo por piloto y aeronave">
              <thead>
                <tr>
                  <th scope="col">Piloto</th>
                  {flota.filas.map((f) => (
                    <th key={f.aeronaveId} scope="col" className={estilos.numero}>
                      {matricula(f.aeronaveId)}
                    </th>
                  ))}
                  {conImportado && (
                    <th scope="col" className={estilos.numero}>
                      Importado (Excel)
                    </th>
                  )}
                  <th scope="col" className={estilos.numero}>
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {pilotos.map((p) => (
                  <tr key={p.tripulanteId}>
                    <th scope="row">{p.nombre}</th>
                    {flota.filas.map((f) => (
                      <td key={f.aeronaveId} className={estilos.numero}>
                        {p.porAeronave[f.aeronaveId]
                          ? formatearDuracion(p.porAeronave[f.aeronaveId])
                          : '—'}
                      </td>
                    ))}
                    {conImportado && (
                      <td className={estilos.numero}>
                        {p.importadoMin ? formatearDuracion(p.importadoMin) : '—'}
                      </td>
                    )}
                    <td className={estilos.numero}>{formatearDuracion(p.totalMin)}</td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
          </>
        )}
      </>
    )
  }

  return (
    <Tarjeta titulo="Horas por aeronave">
      <div className={estilos.controles}>
        <CampoSeleccion
          etiqueta="Periodo"
          value={periodo}
          onChange={(e) => setPeriodo(e.target.value as PeriodoLimite)}
          opciones={PERIODOS.map((p) => ({ valor: p, etiqueta: ETIQUETA_PERIODO[p] }))}
        />
      </div>
      <p className={estilos.nota}>
        Del {fechaParaMostrar(desde)} al {fechaParaMostrar(hasta)}. En la flota cada vuelo cuenta
        una vez; en la tabla por piloto cuenta para el piloto y para el copiloto.
      </p>
      {contenido}
    </Tarjeta>
  )
}
