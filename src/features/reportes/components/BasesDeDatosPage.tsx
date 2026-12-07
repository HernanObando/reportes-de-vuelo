import { useState } from 'react'
import { textoDeCelda, TABLAS_EXPORTABLES } from '@/domain/exportacion'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { Boton, Cargando, EstadoVacio, MensajeError, Tabla, Tarjeta } from '@/shared/ui'
import { useBases, useExportarBases } from '../hooks/useBases'
import estilos from './reportes.module.css'

/** Filas que se dibujan por tabla (el libro de Excel lleva todas). */
const FILAS_VISIBLES = 200

/**
 * Dirección → Aerocivil → Bases de datos (Fase 8.1, director y admin): vista de solo lectura de
 * vuelos, tripulantes, aeronaves, programación, horas importadas y aeropuertos, en pestañas, y
 * exportación de todo a un libro de Excel con una hoja por tabla.
 */
export function BasesDeDatosPage() {
  const bases = useBases()
  const exportar = useExportarBases()
  const { avisar } = useAvisos()
  const [elegida, setElegida] = useState(TABLAS_EXPORTABLES[0].etiqueta)

  const tablas = bases.data
  const actual = tablas?.find((t) => t.nombre === elegida)

  async function exportarTodo() {
    if (!tablas) return
    try {
      const nombre = await exportar.mutateAsync(tablas)
      avisar('exito', `Se descargó ${nombre}.`)
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  return (
    <Tarjeta
      titulo="Bases de datos"
      acciones={
        <Boton
          onClick={() => void exportarTodo()}
          disabled={!tablas}
          cargando={exportar.isPending}
          textoCargando="Generando el libro…"
        >
          Exportar a Excel
        </Boton>
      }
    >
      <p className={estilos.nota}>
        Vista de solo lectura. «Exportar a Excel» descarga un solo libro con una hoja por tabla. Los
        tiempos van en horas y minutos (HH:MM).
      </p>
      {bases.isPending && <Cargando texto="Cargando las tablas…" />}
      {bases.isError && (
        <MensajeError
          titulo="No se pudieron cargar las tablas"
          mensaje={mensajeDeError(bases.error)}
          alReintentar={() => void bases.refetch()}
        />
      )}
      {tablas && (
        <>
          <div role="tablist" aria-label="Tablas" className={estilos.pestanas}>
            {tablas.map((t) => (
              <button
                key={t.nombre}
                type="button"
                role="tab"
                id={`pestana-${t.nombre}`}
                aria-selected={elegida === t.nombre}
                aria-controls="panel-bases"
                className={estilos.pestana}
                onClick={() => setElegida(t.nombre)}
              >
                {t.nombre} ({t.filas.length})
              </button>
            ))}
          </div>
          <div role="tabpanel" id="panel-bases" aria-labelledby={`pestana-${elegida}`}>
            {actual &&
              (actual.filas.length === 0 ? (
                <EstadoVacio titulo={`No hay registros en ${actual.nombre}.`} />
              ) : (
                <>
                  {actual.filas.length > FILAS_VISIBLES && (
                    <p className={estilos.nota}>
                      Se muestran las primeras {FILAS_VISIBLES} de {actual.filas.length} filas. El
                      libro de Excel lleva todas.
                    </p>
                  )}
                  <Tabla etiqueta={`Tabla ${actual.nombre}`}>
                    <thead>
                      <tr>
                        {actual.columnas.map((c) => (
                          <th key={c} scope="col">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {actual.filas.slice(0, FILAS_VISIBLES).map((fila, i) => (
                        <tr key={i}>
                          {actual.columnas.map((c, j) => (
                            <td key={c}>{textoDeCelda(fila[j] ?? null)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </Tabla>
                </>
              ))}
          </div>
        </>
      )}
    </Tarjeta>
  )
}
