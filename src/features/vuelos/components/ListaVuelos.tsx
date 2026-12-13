import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  FILTRO_VUELOS_VACIO,
  filtrarVuelos,
  totalesDeVuelos,
  type FiltroVuelos,
} from '@/domain/historialVuelos'
import type { ArchivoDeExportacion } from '@/domain/exportacionHistorial'
import { formatearDuracion } from '@/domain/tiempos'
import type { Aeronave } from '@/features/mantenimiento'
import {
  Boton,
  Cargando,
  CampoSeleccion,
  CampoTexto,
  EstadoVacio,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useExportarHistorial } from '../hooks/useExportarHistorial'
import { useVuelos } from '../hooks/useVuelos'
import { MAXIMO_FILAS_API, TIPOS_VUELO, type TripulanteDelDirectorio } from '../types'
import { etiquetaTipoVuelo } from './formato'
import estilos from './vuelos.module.css'

interface ListaVuelosProps {
  /** Mes inicial del filtro ("AAAA-MM"); vacío = todos los meses. */
  mesInicial: string
  aeronaves: readonly Aeronave[]
  tripulacion: readonly TripulanteDelDirectorio[]
  /** Ruta base del detalle: "/historial" o "/mis-vuelos". */
  rutaBase: string
  /** El piloto ve solo sus vuelos (RLS): no necesita filtrar por tripulante. */
  conFiltroTripulante: boolean
  nombreDeLaLista: string
  /**
   * Nombre inicial del archivo de «Exportar a Excel», que respeta los filtros elegidos. Sin él no
   * hay botón: en «Mis vuelos» el piloto descarga su bitácora desde Horas (Fase 9.3a).
   */
  archivoDeExportacion?: ArchivoDeExportacion
}

/** Lista de vuelos con filtros (mes, aeronave, tripulante, tipo) y totales del filtro. */
export function ListaVuelos({
  mesInicial,
  aeronaves,
  tripulacion,
  rutaBase,
  conFiltroTripulante,
  nombreDeLaLista,
  archivoDeExportacion,
}: ListaVuelosProps) {
  const [filtro, setFiltro] = useState<FiltroVuelos>({ ...FILTRO_VUELOS_VACIO, mes: mesInicial })
  const consulta = useVuelos(filtro.mes === '' ? null : filtro.mes)
  const exportacion = useExportarHistorial()
  const cambiar = (cambios: Partial<FiltroVuelos>) => setFiltro((f) => ({ ...f, ...cambios }))

  const matricula = (id: string) => aeronaves.find((a) => a.id === id)?.matricula ?? '—'
  const nombre = (id: string | null) =>
    id === null ? '—' : (tripulacion.find((t) => t.id === id)?.nombre ?? '—')

  const vuelos = filtrarVuelos(consulta.data ?? [], filtro)
  const totales = totalesDeVuelos(vuelos)
  const tripulantes = tripulacion.filter((t) => t.cargo === 'piloto' || t.cargo === 'copiloto')

  return (
    <>
      <Tarjeta titulo="Filtros">
        <div className={estilos.rejilla}>
          <CampoTexto
            etiqueta="Mes"
            type="month"
            value={filtro.mes}
            onChange={(e) => cambiar({ mes: e.target.value })}
            ayuda="Déjalo vacío para ver todos los meses."
          />
          <CampoSeleccion
            etiqueta="Aeronave"
            value={filtro.aeronaveId}
            onChange={(e) => cambiar({ aeronaveId: e.target.value })}
            opciones={[
              { valor: '', etiqueta: '(Todas)' },
              ...aeronaves.map((a) => ({ valor: a.id, etiqueta: a.matricula })),
            ]}
          />
          {conFiltroTripulante && (
            <CampoSeleccion
              etiqueta="Tripulante"
              value={filtro.tripulanteId}
              onChange={(e) => cambiar({ tripulanteId: e.target.value })}
              opciones={[
                { valor: '', etiqueta: '(Todos)' },
                ...tripulantes.map((t) => ({ valor: t.id, etiqueta: t.nombre })),
              ]}
            />
          )}
          <CampoSeleccion
            etiqueta="Tipo de vuelo"
            value={filtro.tipoVuelo}
            onChange={(e) => cambiar({ tipoVuelo: e.target.value })}
            opciones={[
              { valor: '', etiqueta: '(Todos)' },
              ...TIPOS_VUELO.map((t) => ({ valor: t.valor, etiqueta: t.etiqueta })),
            ]}
          />
        </div>
      </Tarjeta>

      {consulta.isError ? (
        <MensajeError
          mensaje={mensajeDeError(consulta.error)}
          alReintentar={() => void consulta.refetch()}
        />
      ) : consulta.isPending ? (
        <Cargando />
      ) : (
        <Tarjeta titulo="Resultados">
          <p className={estilos.resultado} data-testid="totales-vuelos" aria-live="polite">
            <strong>{totales.vuelos}</strong> {totales.vuelos === 1 ? 'vuelo' : 'vuelos'} · Tiempo
            total: <strong>{formatearDuracion(totales.tiempoTotalMin)}</strong> · Tiempo de vuelo:{' '}
            <strong>{formatearDuracion(totales.tiempoVueloMin)}</strong>
          </p>
          {(consulta.data?.length ?? 0) >= MAXIMO_FILAS_API && (
            <p className={estilos.errorTexto} role="status">
              Se muestran los primeros {MAXIMO_FILAS_API} vuelos. Elige un mes para ver el resto.
            </p>
          )}
          {archivoDeExportacion && vuelos.length > 0 && (
            <p>
              <Boton
                variante="secundario"
                disabled={exportacion.isPending}
                onClick={() =>
                  exportacion.mutate({
                    archivo: archivoDeExportacion,
                    filtro,
                    textos: { matricula, nombre, tipo: etiquetaTipoVuelo },
                  })
                }
              >
                {exportacion.isPending ? 'Generando…' : 'Exportar a Excel'}
              </Boton>
            </p>
          )}
          {exportacion.isError && <MensajeError mensaje={mensajeDeError(exportacion.error)} />}
          {vuelos.length === 0 ? (
            <EstadoVacio titulo="No hay vuelos con estos filtros." />
          ) : (
            <Tabla etiqueta={nombreDeLaLista}>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Aeronave</th>
                  <th>Piloto</th>
                  <th>Copiloto</th>
                  <th>Ruta</th>
                  <th>Total</th>
                  <th>Vuelo</th>
                  <th>Tipo</th>
                  <th>
                    <span className="solo-lector">Detalle</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {vuelos.map((v) => (
                  <tr key={v.id}>
                    <td>{fechaParaMostrar(v.fecha)}</td>
                    <td>{matricula(v.aeronaveId)}</td>
                    <td>{nombre(v.pilotoId)}</td>
                    <td>{nombre(v.copilotoId)}</td>
                    <td>
                      {v.origen} → {v.destino}
                    </td>
                    <td>{formatearDuracion(v.tiempoTotalMin)}</td>
                    <td>{formatearDuracion(v.tiempoVueloMin)}</td>
                    <td>{etiquetaTipoVuelo(v)}</td>
                    <td>
                      <Link
                        to={`${rutaBase}/${v.id}`}
                        aria-label={`Ver vuelo del ${fechaParaMostrar(v.fecha)} de ${matricula(v.aeronaveId)}, ${v.origen} a ${v.destino}`}
                      >
                        Ver
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
          )}
        </Tarjeta>
      )}
    </>
  )
}
