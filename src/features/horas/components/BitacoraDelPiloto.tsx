import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  aeronavesIncompletas,
  COLUMNAS_DE_HORAS,
  errorDelPeriodo,
  etiquetaDeColumna,
  textoDelPeriodo,
  type AeronaveDeBitacora,
  type PeriodoDeBitacora,
} from '@/domain/bitacora'
import { formatearDuracion } from '@/domain/tiempos'
import { useHoy } from '@/shared/hooks/useHoy'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  Boton,
  Cargando,
  CampoSeleccion,
  CampoTexto,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { useBitacora, useDescargarBitacora } from '../hooks/useBitacora'
import estilos from './horas.module.css'

/** Columnas de vuelo que se ven en la tabla de renglones (copiloto, autónomo y tiempo total). */
const COLUMNAS_DE_VUELO = [
  'copilotoDia',
  'copilotoNoche',
  'copilotoInstrumentos',
  'autonomoDia',
  'autonomoNoche',
  'autonomoInstrumentos',
  'tiempoTotal',
] as const

const OPCIONES_PERIODO = [
  { valor: 'mes', etiqueta: 'Un mes' },
  { valor: 'rango', etiqueta: 'Rango de fechas' },
]

const vacio = (minutos: number) => (minutos > 0 ? formatearDuracion(minutos) : '')

interface BitacoraDelPilotoProps {
  tripulante: { id: string; nombre: string }
  aeronaves: readonly AeronaveDeBitacora[]
  /** Ruta del detalle de un vuelo: «/historial» (Dirección) o «/mis-vuelos» (piloto). */
  rutaDeVuelos: string
}

/**
 * Bitácora de horas del piloto (Fase 9.3a, ADR-0019): renglones del periodo, TOTAL, TOTAL
 * ANTERIOR y GRAN TOTAL, avisos y el botón «Bitácora (Excel)» con el formato de Darío.
 */
export function BitacoraDelPiloto({ tripulante, aeronaves, rutaDeVuelos }: BitacoraDelPilotoProps) {
  const hoy = useHoy()
  const [tipo, setTipo] = useState<PeriodoDeBitacora['tipo']>('mes')
  const [mes, setMes] = useState(hoy.slice(0, 7))
  const [desde, setDesde] = useState(`${hoy.slice(0, 7)}-01`)
  const [hasta, setHasta] = useState(hoy)
  const periodo: PeriodoDeBitacora =
    tipo === 'mes' ? { tipo, anioMes: mes } : { tipo, desde, hasta }
  const errorPeriodo = errorDelPeriodo(periodo)
  const { bitacora, cargando, error, reintentar } = useBitacora(tripulante.id, periodo, aeronaves)
  const descargar = useDescargarBitacora()

  async function descargarExcel() {
    if (!bitacora) return
    try {
      await descargar.mutateAsync({ piloto: tripulante.nombre, periodo, bitacora })
    } catch {
      // El error se muestra debajo de los controles (descargar.error).
    }
  }

  let contenido
  if (errorPeriodo) contenido = null
  else if (error) {
    contenido = <MensajeError mensaje={mensajeDeError(error)} alReintentar={reintentar} />
  } else if (cargando || !bitacora) {
    contenido = <Cargando texto="Armando la bitácora…" />
  } else {
    const incompletas = aeronavesIncompletas(bitacora.renglones)
    contenido = (
      <>
        {bitacora.porVerificar.length > 0 && (
          <div role="alert" className={estilos.nota}>
            <p>
              <strong>{`Vuelos por verificar (${bitacora.porVerificar.length})`}</strong>: no tienen
              hora de despegue o aterrizaje y cuentan sin noche. El director los completa editando
              el vuelo con la información del piloto.
            </p>
            <ul className={estilos.alertas}>
              {bitacora.porVerificar.map((v) => (
                <li key={v.id} className={estilos.alerta}>
                  <Link to={`${rutaDeVuelos}/${v.id}`}>
                    {`${fechaParaMostrar(v.fecha)} · ${v.matricula} · ${v.etapa}`}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {incompletas.length > 0 && (
          <p className={estilos.nota}>
            {`Aeronaves sin marca, clase o tipo: ${incompletas.join(', ')}. Se completan en Mantenimiento.`}
          </p>
        )}

        <Tabla etiqueta={`Bitácora de ${tripulante.nombre}, ${textoDelPeriodo(periodo)}`}>
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Aeronave</th>
              <th scope="col">Etapas</th>
              {COLUMNAS_DE_VUELO.map((c) => (
                <th key={c} scope="col" className={estilos.numero}>
                  {etiquetaDeColumna(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bitacora.renglones.length === 0 ? (
              <tr>
                <td colSpan={3 + COLUMNAS_DE_VUELO.length}>Sin vuelos en el periodo.</td>
              </tr>
            ) : (
              bitacora.renglones.map((r) => (
                <tr key={`${r.fecha}-${r.aeronave.id}`}>
                  <td>{fechaParaMostrar(r.fecha)}</td>
                  <td>{[r.aeronave.matricula, r.aeronave.tipo].filter(Boolean).join(' · ')}</td>
                  <td>{r.etapas}</td>
                  {COLUMNAS_DE_VUELO.map((c) => (
                    <td key={c} className={estilos.numero}>
                      {vacio(r.horas[c])}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </Tabla>

        <Tabla etiqueta="Totales de la bitácora">
          <thead>
            <tr>
              <th scope="col">Columna</th>
              <th scope="col" className={estilos.numero}>
                Total
              </th>
              <th scope="col" className={estilos.numero}>
                Total anterior
              </th>
              <th scope="col" className={estilos.numero}>
                Gran total
              </th>
            </tr>
          </thead>
          <tbody>
            {COLUMNAS_DE_HORAS.map((c) => (
              <tr key={c}>
                <th scope="row">{etiquetaDeColumna(c)}</th>
                <td className={estilos.numero}>{formatearDuracion(bitacora.total[c])}</td>
                <td className={estilos.numero}>{formatearDuracion(bitacora.totalAnterior[c])}</td>
                <td className={estilos.numero}>{formatearDuracion(bitacora.granTotal[c])}</td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      </>
    )
  }

  return (
    <Tarjeta
      titulo="Bitácora de horas"
      acciones={
        <Boton
          variante="secundario"
          disabled={!bitacora || Boolean(errorPeriodo)}
          cargando={descargar.isPending}
          textoCargando="Generando…"
          onClick={() => void descargarExcel()}
        >
          Bitácora (Excel)
        </Boton>
      }
    >
      <div className={estilos.controles}>
        <CampoSeleccion
          etiqueta="Periodo de la bitácora"
          opciones={OPCIONES_PERIODO}
          value={tipo}
          onChange={(e) => setTipo(e.target.value === 'rango' ? 'rango' : 'mes')}
        />
        {tipo === 'mes' ? (
          <CampoTexto
            etiqueta="Mes de la bitácora"
            type="month"
            value={mes}
            onChange={(e) => setMes(e.target.value)}
            error={errorPeriodo ?? undefined}
          />
        ) : (
          <>
            <CampoTexto
              etiqueta="Desde"
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              error={errorPeriodo ?? undefined}
            />
            <CampoTexto
              etiqueta="Hasta"
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
            />
          </>
        )}
      </div>
      <p className={estilos.nota}>
        Un renglón por fecha y aeronave. NOCHE: minutos de vuelo entre 18:00 y 06:00 (hora
        Colombia). TOTAL ANTERIOR: horas previas de la ficha y vuelos anteriores al periodo
        registrados después de su fecha de corte.
      </p>
      {descargar.isError && (
        <p role="alert" className={estilos.nota}>
          {`No se pudo generar la bitácora: ${mensajeDeError(descargar.error)}`}
        </p>
      )}
      {contenido}
    </Tarjeta>
  )
}
