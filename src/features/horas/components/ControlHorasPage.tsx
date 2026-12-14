import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ordenarControl, type ColumnaControl, type DireccionOrden } from '@/domain/controlHoras'
import { esFechaValida } from '@/domain/horas'
import { PERIODOS, type PeriodoLimite } from '@/domain/limites'
import { formatearDuracion } from '@/domain/tiempos'
import { useHoy } from '@/shared/hooks/useHoy'
import {
  Cargando,
  CampoTexto,
  EstadoVacio,
  InsigniaAlerta,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useControlDeHoras } from '../hooks/useCalculosDeHoras'
import { useDatosDeHoras } from '../hooks/useDatosDeHoras'
import { useTripulantesDeHoras } from '../hooks/useTripulantesDeHoras'
import { ETIQUETA_PERIODO, porcentajeEntero, textoNivel } from './formato'
import { HorasPorAeronave } from './HorasPorAeronave'
import estilos from './horas.module.css'
import type { TripulanteDeHoras } from '../types'

const CLASE_CELDA = { verde: '', ambar: estilos.celdaAmbar, rojo: estilos.celdaRoja } as const
const CLASE_FILA = { verde: '', ambar: estilos.filaAmbar, rojo: estilos.filaRoja } as const
const SIN_TRIPULANTES: readonly TripulanteDeHoras[] = []

interface Orden {
  columna: ColumnaControl
  direccion: DireccionOrden
}

/**
 * Control de horas de Dirección: todos los pilotos y copilotos con sus horas en los 5
 * periodos, ordenable, con ámbar y rojo resaltados. Cada nombre abre su panel de horas.
 */
export function ControlHorasPage() {
  const hoy = useHoy()
  const [parametros] = useSearchParams()
  const [fechaEscrita, setFechaEscrita] = useState(parametros.get('fecha') ?? hoy)
  const [orden, setOrden] = useState<Orden>({ columna: 'estado', direccion: 'desc' })
  const referencia = esFechaValida(fechaEscrita) ? fechaEscrita : null

  const tripulantes = useTripulantesDeHoras()
  const datos = useDatosDeHoras(referencia)
  const filas = useControlDeHoras(
    datos.data ?? { vuelos: [], externos: [], importadas: [] },
    tripulantes.lista ?? SIN_TRIPULANTES,
    referencia ?? hoy,
  )
  const ordenadas = useMemo(
    () => ordenarControl(filas, orden.columna, orden.direccion),
    [filas, orden],
  )

  const alOrdenar = (columna: ColumnaControl) =>
    setOrden((actual) =>
      actual.columna === columna
        ? { columna, direccion: actual.direccion === 'asc' ? 'desc' : 'asc' }
        : { columna, direccion: columna === 'nombre' ? 'asc' : 'desc' },
    )

  const encabezado = (columna: ColumnaControl, texto: string, numerico = false) => {
    const activa = orden.columna === columna
    return (
      <th
        key={columna}
        scope="col"
        className={numerico ? estilos.numero : undefined}
        aria-sort={activa ? (orden.direccion === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <button type="button" className={estilos.ordenar} onClick={() => alOrdenar(columna)}>
          {texto}
          <span aria-hidden="true">{activa ? (orden.direccion === 'asc' ? '▲' : '▼') : ''}</span>
        </button>
      </th>
    )
  }

  const fallida = [tripulantes, datos].find((c) => c.error)
  let contenido
  if (fallida) {
    contenido = (
      <MensajeError
        mensaje={mensajeDeError(fallida.error)}
        alReintentar={() => {
          void tripulantes.refetch()
          void datos.refetch()
        }}
      />
    )
  } else if (!referencia) {
    contenido = null
  } else if (tripulantes.cargando || !datos.data) {
    contenido = <Cargando />
  } else if (ordenadas.length === 0) {
    contenido = <EstadoVacio titulo="No hay pilotos ni copilotos activos" />
  } else {
    contenido = (
      <Tabla etiqueta="Horas por tripulante">
        <thead>
          <tr>
            {encabezado('nombre', 'Tripulante')}
            {PERIODOS.map((p: PeriodoLimite) => encabezado(p, ETIQUETA_PERIODO[p], true))}
            {encabezado('estado', 'Estado')}
          </tr>
        </thead>
        <tbody>
          {ordenadas.map((f) => (
            <tr
              key={f.tripulanteId}
              className={CLASE_FILA[f.nivel.estado]}
              data-estado={f.nivel.estado}
            >
              <th scope="row">
                <Link to={`/horas?tripulante=${f.tripulanteId}&fecha=${referencia}`}>
                  {f.nombre}
                </Link>
              </th>
              {f.evaluaciones.map((e) => (
                <td
                  key={e.periodo}
                  className={`${estilos.numero} ${CLASE_CELDA[e.estado]}`}
                  data-estado={e.estado}
                >
                  {formatearDuracion(e.usadoMin)}
                  <br />
                  <span className={estilos.pequeno}>
                    {porcentajeEntero(e)} % de {e.limiteMin / 60} h
                  </span>
                </td>
              ))}
              <td>
                <InsigniaAlerta nivel={f.nivel.estado}>{textoNivel(f.nivel)}</InsigniaAlerta>
              </td>
            </tr>
          ))}
        </tbody>
      </Tabla>
    )
  }

  return (
    <>
      <Tarjeta titulo="Control de horas">
        <div className={estilos.controles}>
          <CampoTexto
            etiqueta="Fecha de referencia"
            type="date"
            value={fechaEscrita}
            onChange={(e) => setFechaEscrita(e.target.value)}
            error={referencia ? undefined : 'Escribe una fecha válida.'}
          />
        </div>
        <p className={estilos.nota}>
          Pilotos y copilotos activos. Haz clic en un nombre para ver su panel de horas. El estado
          es el del límite más exigido.
        </p>
        {contenido}
      </Tarjeta>
      {!fallida && referencia && !tripulantes.cargando && datos.data && (
        <HorasPorAeronave
          tripulantes={tripulantes.lista ?? SIN_TRIPULANTES}
          datos={datos.data}
          referencia={referencia}
        />
      )}
    </>
  )
}
