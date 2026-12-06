import { useState } from 'react'
import {
  hayQueCargar,
  type DecisionDeTripulante,
  type EstadoDeFila,
  type FilaDeVistaPrevia,
  type PersonaDesconocida,
  type VistaPrevia,
} from '@/domain/importacion'
import { NOMBRE_DEL_TIPO } from '@/domain/importacionLectura'
import { useAvisos } from '@/shared/hooks/useAvisos'
import {
  Boton,
  Casilla,
  Cargando,
  CampoSeleccion,
  DialogoConfirmacion,
  EstadoVacio,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useDeshacerImportacion, useImportacion, useImportaciones } from '../hooks/useImportacion'
import type { Importacion } from '../types'
import { momentoParaMostrar, numeroParaMostrar, tituloDelMes } from './formato'
import estilos from './reportes.module.css'

const MAXIMO_DE_FILAS_VISIBLES = 200

const ETIQUETA_DE_ESTADO: Record<EstadoDeFila, string> = {
  cargar: 'Se cargará',
  actualizar: 'Se actualizará',
  duplicado: 'Ya cargada',
  conflicto: 'En conflicto',
  problema: 'Problema',
}

type Filtro = 'problemas' | 'avisos' | 'duplicados' | 'conflictos' | 'cargar' | 'todas'

const OPCIONES_DE_FILTRO = [
  { valor: 'problemas', etiqueta: 'Filas con problemas (no se cargan)' },
  { valor: 'avisos', etiqueta: 'Filas que se cargan con avisos' },
  { valor: 'duplicados', etiqueta: 'Filas ya cargadas (no se repiten)' },
  { valor: 'conflictos', etiqueta: 'Programación en conflicto (se conserva)' },
  { valor: 'cargar', etiqueta: 'Filas que se cargarán' },
  { valor: 'todas', etiqueta: 'Todas las filas' },
] as const

function pasaElFiltro(fila: FilaDeVistaPrevia, filtro: Filtro): boolean {
  switch (filtro) {
    case 'problemas':
      return fila.estado === 'problema'
    case 'avisos':
      return (fila.estado === 'cargar' || fila.estado === 'actualizar') && fila.avisos.length > 0
    case 'duplicados':
      return fila.estado === 'duplicado'
    case 'conflictos':
      return fila.estado === 'conflicto'
    case 'cargar':
      return fila.estado === 'cargar' || fila.estado === 'actualizar'
    case 'todas':
      return true
  }
}

/** "existente:<id>" | "crear" | "omitir" | "" ↔ la decisión del usuario. */
function valorDeDecision(decision: DecisionDeTripulante | null): string {
  if (decision === null) return ''
  return decision.tipo === 'existente' ? `existente:${decision.id}` : decision.tipo
}

function decisionDeValor(valor: string): DecisionDeTripulante | null {
  if (valor === 'crear' || valor === 'omitir') return { tipo: valor }
  return valor.startsWith('existente:') ? { tipo: 'existente', id: valor.slice(10) } : null
}

/**
 * Dirección → Aerocivil → Importar Excel (Fase 8.2, ADR-0014; director y admin): carga los libros
 * anteriores de la compañía (CONTROL DE VUELOS, HORAS DIARIAS y PROGRAMACIÓN) en tres pasos: subir
 * y detectar, vista previa con problemas, y confirmar. Nada se guarda antes de confirmar.
 */
export function ImportarExcelPage() {
  const flujo = useImportacion()
  const historial = useImportaciones()
  const deshacer = useDeshacerImportacion()
  const { avisar } = useAvisos()
  const [filtro, setFiltro] = useState<Filtro>('problemas')
  const [confirmando, setConfirmando] = useState(false)
  const [porDeshacer, setPorDeshacer] = useState<Importacion | null>(null)

  const { paso, datos, vista, decisiones, resultado, leer, cargar } = flujo

  function confirmarCarga() {
    setConfirmando(false)
    flujo.confirmar()
  }

  async function confirmarDeshacer() {
    if (!porDeshacer) return
    try {
      await deshacer.mutateAsync(porDeshacer.id)
      avisar('exito', `Se deshizo la importación de ${porDeshacer.archivo}.`)
    } catch (error) {
      avisar('error', mensajeDeError(error))
    } finally {
      setPorDeshacer(null)
    }
  }

  const ultimaAplicada = historial.data?.find((i) => i.estado === 'aplicada')

  return (
    <>
      <Tarjeta titulo={paso === 3 ? 'Importación terminada' : '1. Archivo de Excel'}>
        {paso === 1 && (
          <>
            <p className={estilos.nota}>
              Carga los libros anteriores de la compañía: CONTROL DE VUELOS, HORAS DIARIAS
              QUINCENALES Y MENSUALES PILOTOS y PROGRAMACIÓN PILOTOS (.xlsx, máximo 15 MB). Primero
              verás qué se cargaría y qué problemas tiene cada fila; nada se guarda hasta que
              confirmes.
            </p>
            <div className={estilos.campoNota}>
              <label htmlFor="archivo-excel" className={estilos.etiquetaArchivo}>
                Libro de Excel (.xlsx)
              </label>
              <input
                id="archivo-excel"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={leer.isPending}
                onChange={(e) => {
                  const archivo = e.target.files?.[0]
                  if (archivo) flujo.elegirArchivo(archivo)
                  e.target.value = ''
                }}
              />
            </div>
            {leer.isPending && <Cargando texto="Leyendo el archivo y comparándolo con la base…" />}
            {leer.isError && (
              <MensajeError
                titulo="No se pudo leer el archivo"
                mensaje={mensajeDeError(leer.error)}
              />
            )}
          </>
        )}

        {paso === 2 && datos && (
          <>
            <p className={estilos.nota}>
              <strong>{datos.archivo.nombre}</strong>
              {datos.archivo.tipo && ` · ${NOMBRE_DEL_TIPO[datos.archivo.tipo]}`}
            </p>
            {datos.archivo.problema && (
              <MensajeError
                titulo="No se puede importar este archivo"
                mensaje={datos.archivo.problema}
              />
            )}
            <Tabla etiqueta="Hojas del archivo">
              <thead>
                <tr>
                  <th scope="col">Hoja</th>
                  <th scope="col">Contenido</th>
                  <th scope="col">Filas leídas</th>
                  <th scope="col">Nota</th>
                </tr>
              </thead>
              <tbody>
                {datos.archivo.hojas.map((h, i) => (
                  <tr key={`${h.nombre}-${i}`}>
                    <th scope="row">{h.nombre}</th>
                    <td>
                      {h.tipo === null ? '—' : NOMBRE_DEL_TIPO[h.tipo]}
                      {h.anioMes && ` · ${tituloDelMes(h.anioMes)}`}
                    </td>
                    <td className={estilos.numero}>{numeroParaMostrar(h.cantidad)}</td>
                    <td>{h.nota ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
            <div className={estilos.acciones}>
              <Boton variante="secundario" onClick={flujo.empezarDeNuevo}>
                Elegir otro archivo
              </Boton>
            </div>
          </>
        )}

        {paso === 3 && resultado && (
          <>
            <p role="status">
              Se importó <strong>{resultado.archivo}</strong>:{' '}
              {numeroParaMostrar(resultado.filasCargadas)}{' '}
              {resultado.filasCargadas === 1 ? 'fila cargada' : 'filas cargadas'}
              {resultado.tripulantesNuevos > 0 &&
                ` y ${numeroParaMostrar(resultado.tripulantesNuevos)} ${resultado.tripulantesNuevos === 1 ? 'tripulante nuevo' : 'tripulantes nuevos'}`}
              . Queda en el registro de abajo y se puede deshacer.
            </p>
            <div className={estilos.acciones}>
              <Boton onClick={flujo.empezarDeNuevo}>Importar otro archivo</Boton>
            </div>
          </>
        )}
      </Tarjeta>

      {paso === 2 && vista && (
        <VistaPreviaDelArchivo
          vista={vista}
          tripulantes={datos?.catalogos?.tripulantes ?? []}
          decisiones={decisiones.tripulantes}
          sobrescribir={decisiones.sobrescribirProgramacion}
          filtro={filtro}
          alFiltrar={setFiltro}
          alDecidir={flujo.decidir}
          alSobrescribir={flujo.sobrescribirProgramacion}
        />
      )}

      {paso === 2 && vista && (
        <Tarjeta titulo="3. Confirmar y cargar">
          {cargar.isError && (
            <MensajeError titulo="No se cargó nada" mensaje={mensajeDeError(cargar.error)} />
          )}
          <p className={estilos.nota}>
            Se cargan solo las filas marcadas «Se cargará» o «Se actualizará». Las filas con
            problema se saltan. Si algo falla durante la carga, no queda nada a medias.
          </p>
          <div className={estilos.acciones}>
            <Boton
              disabled={!hayQueCargar(vista)}
              cargando={cargar.isPending}
              textoCargando="Cargando…"
              onClick={() => setConfirmando(true)}
            >
              {`Confirmar y cargar ${numeroParaMostrar(vista.contadores.cargar + vista.contadores.actualizar)} filas`}
            </Boton>
            <Boton variante="secundario" onClick={flujo.empezarDeNuevo} disabled={cargar.isPending}>
              Cancelar
            </Boton>
          </div>
        </Tarjeta>
      )}

      <Tarjeta titulo="Importaciones anteriores">
        {historial.isPending && <Cargando texto="Cargando el registro…" />}
        {historial.isError && (
          <MensajeError
            titulo="No se pudo cargar el registro"
            mensaje={mensajeDeError(historial.error)}
            alReintentar={() => void historial.refetch()}
          />
        )}
        {historial.isSuccess &&
          (historial.data.length === 0 ? (
            <EstadoVacio titulo="Todavía no se ha importado ningún archivo." />
          ) : (
            <>
              <p className={estilos.nota}>
                Solo se puede deshacer la última importación aplicada (así nunca se pisa lo de otra
                posterior).
              </p>
              <Tabla etiqueta="Importaciones anteriores">
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Archivo</th>
                    <th scope="col">Tipo</th>
                    <th scope="col">Cargado</th>
                    <th scope="col">Hecha por</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {historial.data.map((i) => (
                    <tr key={i.id}>
                      <th scope="row">{momentoParaMostrar(i.creadaEn)}</th>
                      <td>{i.archivo}</td>
                      <td>{NOMBRE_DEL_TIPO[i.tipo]}</td>
                      <td>{resumenDeCreados(i)}</td>
                      <td>{i.creadaPor ?? '—'}</td>
                      <td>
                        {i.estado === 'aplicada'
                          ? 'Aplicada'
                          : `Deshecha el ${i.deshechaEn ? momentoParaMostrar(i.deshechaEn) : ''}${i.deshechaPor ? ` por ${i.deshechaPor}` : ''}`}
                      </td>
                      <td>
                        {i.id === ultimaAplicada?.id && (
                          <Boton
                            variante="peligro"
                            tamano="pequeno"
                            aria-label={`Deshacer la importación de ${i.archivo}`}
                            onClick={() => setPorDeshacer(i)}
                          >
                            Deshacer
                          </Boton>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Tabla>
            </>
          ))}
      </Tarjeta>

      <DialogoConfirmacion
        abierto={confirmando}
        titulo="Confirmar la importación"
        textoConfirmar="Cargar"
        alConfirmar={confirmarCarga}
        alCancelar={() => setConfirmando(false)}
      >
        {vista && (
          <p>
            Se cargarán {numeroParaMostrar(vista.contadores.cargar + vista.contadores.actualizar)}{' '}
            filas de {vista.archivo}
            {vista.carga.tripulantes_nuevos.length > 0 &&
              ` y se crearán ${numeroParaMostrar(vista.carga.tripulantes_nuevos.length)} tripulantes nuevos`}
            . Si algo falla, no se carga nada. Después podrás deshacerlo desde el registro.
          </p>
        )}
      </DialogoConfirmacion>

      <DialogoConfirmacion
        abierto={porDeshacer !== null}
        titulo="Deshacer la importación"
        textoConfirmar="Deshacer importación"
        peligroso
        procesando={deshacer.isPending}
        alConfirmar={() => void confirmarDeshacer()}
        alCancelar={() => setPorDeshacer(null)}
      >
        {porDeshacer && (
          <p>
            Se borrará lo que creó la importación de {porDeshacer.archivo} (
            {resumenDeCreados(porDeshacer)}) y se restaurarán los valores que reemplazó. Si ya
            cambiaste esas filas después, esos cambios se perderán. Si lo importado ya tiene otros
            datos que dependen de él, no se deshace nada.
          </p>
        )}
      </DialogoConfirmacion>
    </>
  )
}

function resumenDeCreados(i: Importacion): string {
  const partes = [
    [i.creados.vuelos, 'vuelos'],
    [i.creados.horas, 'días de horas'],
    [i.creados.programacion, 'días programados'],
    [i.creados.tripulantes, 'tripulantes nuevos'],
  ] as const
  const con = partes.filter(([n]) => n > 0).map(([n, texto]) => `${numeroParaMostrar(n)} ${texto}`)
  return con.length === 0 ? 'nada' : con.join(', ')
}

interface VistaPreviaProps {
  vista: VistaPrevia
  tripulantes: readonly { id: string; nombre: string }[]
  decisiones: Readonly<Record<string, DecisionDeTripulante>>
  sobrescribir: boolean
  filtro: Filtro
  alFiltrar: (filtro: Filtro) => void
  alDecidir: (clave: string, decision: DecisionDeTripulante | null) => void
  alSobrescribir: (valor: boolean) => void
}

/** Paso 2: contadores, lo que falta resolver y la lista de filas con sus problemas. */
function VistaPreviaDelArchivo({
  vista,
  tripulantes,
  decisiones,
  sobrescribir,
  filtro,
  alFiltrar,
  alDecidir,
  alSobrescribir,
}: VistaPreviaProps) {
  const c = vista.contadores
  const filas = vista.filas.filter((f) => pasaElFiltro(f, filtro))
  return (
    <Tarjeta titulo="2. Vista previa (nada se ha guardado todavía)">
      <dl className={estilos.indicadores}>
        <Indicador titulo="Filas leídas" valor={c.total} />
        <Indicador titulo="Se cargarán" valor={c.cargar} />
        <Indicador titulo="Se actualizarán" valor={c.actualizar} />
        <Indicador titulo="Ya cargadas" valor={c.duplicados} />
        <Indicador titulo="En conflicto" valor={c.conflictos} />
        <Indicador titulo="Con problemas" valor={c.conProblemas} />
        <Indicador titulo="Se cargan con avisos" valor={c.conAvisos} />
      </dl>
      {vista.meses.length > 0 && (
        <p className={estilos.nota}>
          Meses del archivo: {vista.meses.map(tituloDelMes).join(', ')}.
        </p>
      )}

      {vista.aeronavesFaltantes.length > 0 && (
        <MensajeError
          titulo="Aeronaves que no están registradas"
          mensaje={`${vista.aeronavesFaltantes.map((a) => `${a.codigo} (${a.filas} filas)`).join(', ')}. La importación nunca crea aeronaves: regístralas (las crea el admin) y vuelve a leer el archivo.`}
        />
      )}
      {vista.aeropuertosFaltantes.length > 0 && (
        <MensajeError
          titulo="Aeropuertos que no están registrados"
          mensaje={`${vista.aeropuertosFaltantes.map((a) => `${a.codigo} (${a.filas} filas)`).join(', ')}. Agrégalos en Dirección → Aeropuertos y vuelve a leer el archivo.`}
        />
      )}

      {vista.desconocidos.length > 0 && (
        <Tarjeta nivel={3} titulo="Tripulantes que no se encontraron por nombre">
          <p className={estilos.nota}>
            Elige qué hacer con cada nombre. Las filas de un nombre sin decidir u omitido no se
            cargan. «Crear» agrega al tripulante con el nombre del archivo (sin «Capt.»); después lo
            puedes completar en Tripulación.
          </p>
          <Tabla etiqueta="Tripulantes sin coincidencia">
            <thead>
              <tr>
                <th scope="col">Nombre en el archivo</th>
                <th scope="col">Filas</th>
                <th scope="col">Qué hacer</th>
              </tr>
            </thead>
            <tbody>
              {vista.desconocidos.map((d) => (
                <tr key={d.clave}>
                  <th scope="row">{d.nombre}</th>
                  <td className={estilos.numero}>{numeroParaMostrar(d.usos)}</td>
                  <td>
                    <SelectorDeDecision
                      desconocido={d}
                      tripulantes={tripulantes}
                      valor={valorDeDecision(decisiones[d.clave] ?? null)}
                      alCambiar={(valor) => alDecidir(d.clave, decisionDeValor(valor))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        </Tarjeta>
      )}

      {vista.tipo === 'programacion' && (
        <Casilla
          etiqueta="Sobrescribir lo que ya tiene otro estado programado en la app"
          ayuda="Por defecto se conserva lo que ya está en la app (sale como «En conflicto»). El estado cumplido nunca se toca."
          checked={sobrescribir}
          onChange={(e) => alSobrescribir(e.target.checked)}
        />
      )}

      <div className={estilos.mes}>
        <CampoSeleccion
          etiqueta="Mostrar"
          opciones={OPCIONES_DE_FILTRO}
          value={filtro}
          onChange={(e) => alFiltrar(e.target.value as Filtro)}
        />
      </div>
      {filas.length === 0 ? (
        <EstadoVacio titulo="No hay filas en esta lista." />
      ) : (
        <>
          <Tabla etiqueta="Filas del archivo">
            <thead>
              <tr>
                <th scope="col">Hoja</th>
                <th scope="col">Fila</th>
                <th scope="col">Contenido</th>
                <th scope="col">Estado</th>
                <th scope="col">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {filas.slice(0, MAXIMO_DE_FILAS_VISIBLES).map((f, i) => (
                <tr key={`${f.hoja}-${f.fila}-${i}`}>
                  <th scope="row">{f.hoja}</th>
                  <td className={estilos.numero}>{f.fila}</td>
                  <td>{f.resumen}</td>
                  <td>{ETIQUETA_DE_ESTADO[f.estado]}</td>
                  <td>{[...f.problemas, ...f.avisos].join(' ')}</td>
                </tr>
              ))}
            </tbody>
          </Tabla>
          {filas.length > MAXIMO_DE_FILAS_VISIBLES && (
            <p className={estilos.nota}>
              Se muestran las primeras {MAXIMO_DE_FILAS_VISIBLES} de{' '}
              {numeroParaMostrar(filas.length)} filas.
            </p>
          )}
        </>
      )}
    </Tarjeta>
  )
}

function Indicador({ titulo, valor }: { titulo: string; valor: number }) {
  return (
    <div className={estilos.indicador}>
      <dt>{titulo}</dt>
      <dd>{numeroParaMostrar(valor)}</dd>
    </div>
  )
}

interface SelectorDeDecisionProps {
  desconocido: PersonaDesconocida
  tripulantes: readonly { id: string; nombre: string }[]
  valor: string
  alCambiar: (valor: string) => void
}

function SelectorDeDecision({
  desconocido,
  tripulantes,
  valor,
  alCambiar,
}: SelectorDeDecisionProps) {
  const parecidos = new Set(desconocido.sugerencias.map((s) => s.id))
  const ordenados = [...tripulantes].sort(
    (a, b) =>
      Number(parecidos.has(b.id)) - Number(parecidos.has(a.id)) ||
      a.nombre.localeCompare(b.nombre, 'es'),
  )
  return (
    <select
      className={estilos.selector}
      aria-label={`Qué hacer con ${desconocido.nombre}`}
      value={valor}
      onChange={(e) => alCambiar(e.target.value)}
    >
      <option value="">— Sin decidir —</option>
      {ordenados.map((t) => (
        <option key={t.id} value={`existente:${t.id}`}>
          {`Es ${t.nombre}${parecidos.has(t.id) ? ' (parecido)' : ''}`}
        </option>
      ))}
      <option value="crear">Crear como tripulante nuevo</option>
      <option value="omitir">Omitir (no cargar sus filas)</option>
    </select>
  )
}
