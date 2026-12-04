import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ORDEN_CARGOS, type AlertaVencimiento } from '@/domain/vencimientos'
import { useHoy } from '@/shared/hooks/useHoy'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import {
  Boton,
  Cargando,
  EnlaceBoton,
  EstadoVacio,
  InsigniaAlerta,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { useAlertasDeVencimiento, useTripulantes } from '../hooks/useTripulantes'
import {
  ETIQUETA_CARGO,
  ETIQUETA_CARGO_PLURAL,
  type CargoTripulante,
  type Tripulante,
} from '../types'
import { TablaAlertas } from './TablaAlertas'
import estilos from './tripulacion.module.css'

const SIN_TRIPULANTES: Tripulante[] = []

/** Cargo y luego nombre, como el tablero del prototipo. */
function porCargoYNombre(a: Tripulante, b: Tripulante): number {
  return (
    ORDEN_CARGOS.indexOf(a.cargo) - ORDEN_CARGOS.indexOf(b.cargo) ||
    a.nombre.localeCompare(b.nombre, 'es')
  )
}

function contarPorTripulante(alertas: readonly AlertaVencimiento[]) {
  const conteo = new Map<string, { rojo: number; ambar: number }>()
  for (const a of alertas) {
    const actual = conteo.get(a.tripulanteId) ?? { rojo: 0, ambar: 0 }
    actual[a.estado] += 1
    conteo.set(a.tripulanteId, actual)
  }
  return conteo
}

function ResumenAlertas({ rojo, ambar }: { rojo: number; ambar: number }) {
  if (rojo === 0 && ambar === 0) return <InsigniaAlerta nivel="verde">Sin alertas</InsigniaAlerta>
  return (
    <span className={estilos.filtros}>
      {rojo > 0 && <InsigniaAlerta nivel="rojo">{`${rojo} en rojo`}</InsigniaAlerta>}
      {ambar > 0 && <InsigniaAlerta nivel="ambar">{`${ambar} en ámbar`}</InsigniaAlerta>}
    </span>
  )
}

const rutaFicha = (id: string) => `tripulantes/${id}`

/**
 * Tablero de operaciones (Dirección): filtros por cargo con conteos, alertas de
 * vencimiento (rojos primero) y lista de tripulantes. Prototipo: tabOps.
 */
export function TableroOperacionesPage() {
  const consulta = useTripulantes()
  const hoy = useHoy()
  const [filtro, setFiltro] = useState<CargoTripulante | null>(null)

  const todos = consulta.data ?? SIN_TRIPULANTES
  const visibles = useMemo(
    () => todos.filter((t) => filtro === null || t.cargo === filtro).sort(porCargoYNombre),
    [todos, filtro],
  )
  const alertas = useAlertasDeVencimiento(visibles, hoy)
  const alertasPorTripulante = useMemo(() => contarPorTripulante(alertas), [alertas])

  const nuevo = <EnlaceBoton to="tripulantes/nuevo">+ Nuevo tripulante</EnlaceBoton>

  return (
    <>
      <Tarjeta titulo="Tablero de operaciones" acciones={nuevo}>
        <p className={estilos.nota}>
          Información de cada tripulante: pilotos, copilotos, operadores y despachadores. Alertas de
          vencimiento: ámbar a 2 meses o menos; rojo a 1 mes o menos o vencido (en otros cursos,
          ámbar a 2 meses y rojo al vencer). Los tripulantes inactivos no generan alertas.
        </p>
        {consulta.isSuccess && (
          <div role="group" aria-label="Filtrar por cargo" className={estilos.filtros}>
            <Boton
              variante="secundario"
              tamano="pequeno"
              aria-pressed={filtro === null}
              onClick={() => setFiltro(null)}
            >
              {`Todos (${todos.length})`}
            </Boton>
            {ORDEN_CARGOS.map((cargo) => (
              <Boton
                key={cargo}
                variante="secundario"
                tamano="pequeno"
                aria-pressed={filtro === cargo}
                onClick={() => setFiltro(cargo)}
              >
                {`${ETIQUETA_CARGO_PLURAL[cargo]} (${todos.filter((t) => t.cargo === cargo).length})`}
              </Boton>
            ))}
          </div>
        )}
      </Tarjeta>

      {consulta.isPending && <Cargando texto="Cargando tripulación…" />}

      {consulta.isError && (
        <MensajeError
          titulo="No se pudo cargar la tripulación"
          mensaje={consulta.error.message}
          alReintentar={() => void consulta.refetch()}
        />
      )}

      {consulta.isSuccess && (
        <>
          <Tarjeta titulo={`Alertas de vencimiento (${alertas.length})`}>
            {alertas.length === 0 ? (
              <p className={estilos.vacio}>No hay certificados vencidos ni por vencer.</p>
            ) : (
              <TablaAlertas alertas={alertas} hoy={hoy} rutaFicha={rutaFicha} />
            )}
          </Tarjeta>

          <Tarjeta titulo="Tripulantes">
            {visibles.length === 0 ? (
              <EstadoVacio
                titulo={
                  filtro === null
                    ? 'Aún no hay tripulantes registrados.'
                    : `No hay ${ETIQUETA_CARGO_PLURAL[filtro].toLowerCase()} registrados.`
                }
                accion={nuevo}
              />
            ) : (
              <Tabla etiqueta="Tripulantes">
                <thead>
                  <tr>
                    <th scope="col">Nombre completo</th>
                    <th scope="col">Cargo</th>
                    <th scope="col">Documento</th>
                    <th scope="col">Vinculación</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Vencimientos</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <Link to={rutaFicha(t.id)} className={estilos.nombre}>
                          {t.nombre}
                        </Link>
                      </td>
                      <td>{ETIQUETA_CARGO[t.cargo]}</td>
                      <td>{t.documentoIdentidad ?? <span className={estilos.sinDato}>—</span>}</td>
                      <td>
                        {t.fechaVinculacion ? (
                          fechaParaMostrar(t.fechaVinculacion)
                        ) : (
                          <span className={estilos.sinDato}>—</span>
                        )}
                      </td>
                      <td>
                        {t.activo ? (
                          'Activo'
                        ) : (
                          <InsigniaAlerta nivel="neutro">Inactivo</InsigniaAlerta>
                        )}
                      </td>
                      <td>
                        {t.activo ? (
                          <ResumenAlertas
                            {...(alertasPorTripulante.get(t.id) ?? { rojo: 0, ambar: 0 })}
                          />
                        ) : (
                          <span className={estilos.sinDato}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Tabla>
            )}
          </Tarjeta>
        </>
      )}
    </>
  )
}
