import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  aeronavesIncompletas,
  COLUMNAS_DE_HORAS,
  errorDelPeriodo,
  textoDelPeriodo,
  textosDelRenglon,
  type AeronaveDeBitacora,
  type HojaDeBitacora,
  type HorasDeBitacora,
  type PeriodoDeBitacora,
  type TextosDelRenglon,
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

/** Columnas de texto en el orden de la plantilla (CARACTERÍSTICAS DEL AVIÓN, ETAPAS, OBSERVACIONES). */
const COLUMNAS_DE_TEXTO: readonly { clave: keyof TextosDelRenglon; titulo: string }[] = [
  { clave: 'marca', titulo: 'Marca' },
  { clave: 'clase', titulo: 'Clase' },
  { clave: 'tipo', titulo: 'Tipo' },
  { clave: 'matricula', titulo: 'Matrícula' },
  { clave: 'marcaMotor', titulo: 'Marca motor' },
  { clave: 'hp', titulo: 'H.P.' },
]

/** Subtítulo de cada columna de horas, como en la plantilla (segunda fila del encabezado). */
const SUBTITULO_DE_HORAS: Record<keyof HorasDeBitacora, string> = {
  simulador: 'Entrenador',
  escuelaDobleComando: 'Doble com. día',
  escuelaSolo: 'Solo',
  escuelaNoche: 'Noche',
  escuelaInstrumentosSim: 'Instrum. sim',
  copilotoDia: 'Día',
  copilotoNoche: 'Noche',
  copilotoInstrumentos: 'Instrum',
  autonomoDia: 'Día',
  autonomoNoche: 'Noche',
  autonomoInstrumentos: 'Instrum',
  tiempoTotal: 'Tiempo total',
}

/** Columnas de horas con subtítulo (todas menos TIEMPO TOTAL, que ocupa las dos filas). */
const HORAS_CON_SUBTITULO = COLUMNAS_DE_HORAS.filter((c) => c !== 'tiempoTotal')

/** Fecha + 6 del avión + ETAPAS + OBSERVACIONES: lo que ocupa la etiqueta de las filas de totales. */
const COLUMNAS_ANTES_DE_LAS_HORAS = 1 + COLUMNAS_DE_TEXTO.length + 2
const TOTAL_DE_COLUMNAS = COLUMNAS_ANTES_DE_LAS_HORAS + COLUMNAS_DE_HORAS.length

const FILAS_DE_TOTALES: readonly {
  titulo: string
  clave: 'total' | 'totalAnterior' | 'granTotal'
}[] = [
  { titulo: 'TOTAL', clave: 'total' },
  { titulo: 'TOTAL ANTERIOR', clave: 'totalAnterior' },
  { titulo: 'GRAN TOTAL', clave: 'granTotal' },
]

const OPCIONES_PERIODO = [
  { valor: 'mes', etiqueta: 'Un mes' },
  { valor: 'rango', etiqueta: 'Rango de fechas' },
]

const vacio = (minutos: number) => (minutos > 0 ? formatearDuracion(minutos) : '')

/**
 * Una hoja de la bitácora como en el Excel: dos filas de encabezado agrupadas como la plantilla,
 * hasta 11 renglones y al final TOTAL, TOTAL ANTERIOR y GRAN TOTAL (los de hojasDeBitacora, los
 * mismos que escribe el Excel; los totales siempre se escriben, 00:00 incluido).
 */
function HojaEnPantalla({ hoja, etiqueta }: { hoja: HojaDeBitacora; etiqueta: string }) {
  return (
    <div className={estilos.planilla}>
      <Tabla etiqueta={etiqueta}>
        <thead>
          <tr>
            <th scope="col" rowSpan={2}>
              Fecha
            </th>
            <th scope="colgroup" colSpan={COLUMNAS_DE_TEXTO.length}>
              Características del avión
            </th>
            <th scope="col" rowSpan={2} className={estilos.etapas}>
              Etapas
            </th>
            <th scope="col" rowSpan={2} className={estilos.observaciones}>
              Observaciones
            </th>
            <th scope="colgroup">Simulador</th>
            <th scope="colgroup" colSpan={4}>
              Escuela de entrenamiento
            </th>
            <th scope="colgroup" colSpan={3}>
              Copiloto
            </th>
            <th scope="colgroup" colSpan={3}>
              Autónomo
            </th>
            <th scope="col" rowSpan={2}>
              Tiempo total
            </th>
          </tr>
          <tr>
            {COLUMNAS_DE_TEXTO.map((c) => (
              <th key={c.clave} scope="col">
                {c.titulo}
              </th>
            ))}
            {HORAS_CON_SUBTITULO.map((c) => (
              <th key={c} scope="col">
                {SUBTITULO_DE_HORAS[c]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {hoja.renglones.length === 0 && (
            <tr>
              <td colSpan={TOTAL_DE_COLUMNAS}>Sin vuelos ni simulador en el periodo.</td>
            </tr>
          )}
          {hoja.renglones.map((r) => {
            const textos = textosDelRenglon(r)
            return (
              <tr key={r.tipo === 'vuelo' ? `${r.fecha}-${r.aeronave.id}` : r.sesionId}>
                <td>{fechaParaMostrar(r.fecha)}</td>
                {COLUMNAS_DE_TEXTO.map((c) => (
                  <td key={c.clave}>{textos[c.clave]}</td>
                ))}
                <td className={estilos.etapas}>{textos.etapas}</td>
                <td className={estilos.observaciones}>{textos.observaciones}</td>
                {COLUMNAS_DE_HORAS.map((c) => (
                  <td key={c} className={estilos.numero}>
                    {vacio(r.horas[c])}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          {FILAS_DE_TOTALES.map((f) => (
            <tr key={f.clave} className={estilos.filaTotal}>
              <th scope="row" colSpan={COLUMNAS_ANTES_DE_LAS_HORAS}>
                {f.titulo}
              </th>
              {COLUMNAS_DE_HORAS.map((c) => (
                <td key={c} className={estilos.numero}>
                  {formatearDuracion(hoja[f.clave][c])}
                </td>
              ))}
            </tr>
          ))}
        </tfoot>
      </Tabla>
    </div>
  )
}

interface BitacoraDelPilotoProps {
  tripulante: { id: string; nombre: string }
  aeronaves: readonly AeronaveDeBitacora[]
  /** Ruta del detalle de un vuelo: «/historial» (Dirección) o «/mis-vuelos» (piloto). */
  rutaDeVuelos: string
  /** La ve el propio piloto (cambia el aviso cuando faltan las horas de la última bitácora). */
  esPiloto?: boolean
}

export const AVISO_SIN_HORAS_PREVIAS_PILOTO =
  'No hay horas de la última bitácora registradas; pídele al director de operaciones que las ingrese.'
export const AVISO_SIN_HORAS_PREVIAS_DIRECCION =
  'No hay horas de la última bitácora registradas para este tripulante; se ingresan en su ficha («Horas de la última bitácora»).'

/**
 * Bitácora de horas del piloto (Fase 9.3a, ADR-0019): renglones del periodo, TOTAL, TOTAL
 * ANTERIOR y GRAN TOTAL, avisos y el botón «Descargar bitácora (Excel)» con el formato de Darío.
 * Sin horas de la última bitácora, TOTAL ANTERIOR parte de 0 y se avisa en pantalla.
 */
export function BitacoraDelPiloto({
  tripulante,
  aeronaves,
  rutaDeVuelos,
  esPiloto = false,
}: BitacoraDelPilotoProps) {
  const hoy = useHoy()
  const [tipo, setTipo] = useState<PeriodoDeBitacora['tipo']>('mes')
  const [mes, setMes] = useState(hoy.slice(0, 7))
  const [desde, setDesde] = useState(`${hoy.slice(0, 7)}-01`)
  const [hasta, setHasta] = useState(hoy)
  const periodo: PeriodoDeBitacora =
    tipo === 'mes' ? { tipo, anioMes: mes } : { tipo, desde, hasta }
  const errorPeriodo = errorDelPeriodo(periodo)
  // La hoja que se ve vuelve a la primera cuando cambia el periodo.
  const clavePeriodo = JSON.stringify(periodo)
  const [paginacion, setPaginacion] = useState({ clave: clavePeriodo, indice: 0 })
  const { bitacora, sinHorasPrevias, cargando, error, reintentar } = useBitacora(
    tripulante.id,
    periodo,
    aeronaves,
  )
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
    const total = bitacora.hojas.length
    const indice = paginacion.clave === clavePeriodo ? Math.min(paginacion.indice, total - 1) : 0
    const irA = (i: number) => setPaginacion({ clave: clavePeriodo, indice: i })
    contenido = (
      <>
        {sinHorasPrevias && (
          <p role="status" className={estilos.nota}>
            {esPiloto ? AVISO_SIN_HORAS_PREVIAS_PILOTO : AVISO_SIN_HORAS_PREVIAS_DIRECCION}
          </p>
        )}
        {bitacora.porVerificar.length > 0 && (
          <div role="alert" className={estilos.nota}>
            <p>
              <strong>{`Vuelos por verificar (${bitacora.porVerificar.length})`}</strong>: no se
              cuentan en la bitácora hasta corregirlos. El director los corrige editando el vuelo
              con la información del piloto.
            </p>
            <ul className={estilos.alertas}>
              {bitacora.porVerificar.map((v) => (
                <li key={v.id} className={estilos.alerta}>
                  {/* Un vuelo externo se corrige en la página Vuelo (sección Vuelos externos). */}
                  <Link to={v.externo ? '/vuelo' : `${rutaDeVuelos}/${v.id}`}>
                    {`${fechaParaMostrar(v.fecha)} · ${v.matricula}${v.externo ? ' (externo)' : ''} · ${v.etapa}`}
                  </Link>
                  {` — ${v.motivo}`}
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

        <div className={estilos.paginacion}>
          <Boton variante="secundario" disabled={indice === 0} onClick={() => irA(indice - 1)}>
            Anterior
          </Boton>
          <span aria-live="polite">{`Hoja ${indice + 1} de ${total}`}</span>
          <Boton
            variante="secundario"
            disabled={indice >= total - 1}
            onClick={() => irA(indice + 1)}
          >
            Siguiente
          </Boton>
        </div>
        <HojaEnPantalla
          hoja={bitacora.hojas[indice]}
          etiqueta={`Bitácora de ${tripulante.nombre}, ${textoDelPeriodo(periodo)}`}
        />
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
          Descargar bitácora (Excel)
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
        Igual que el Excel: hojas de 11 renglones, un renglón por fecha y aeronave (Observaciones
        lleva sus tipos de vuelo) y uno por sesión de simulador (Observaciones dice «Simulador»; su
        descripción, si se escribió, va en Etapas; no suma en el tiempo total). Las horas salen del
        tiempo total (encendido a apagado): NOCHE son los minutos entre 18:00 y 06:00 hora Colombia;
        Instrum., los instrumentos reportados; Día, el resto. Un vuelo de entrenamiento va en
        Escuela de entrenamiento (Día en Doble com. día, Noche en Noche, Instrum. en Instrum. sim.)
        sin importar el cargo. TOTAL ANTERIOR de la hoja 1: horas de la última bitácora de la ficha
        más lo registrado después de su fecha y antes del periodo.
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
