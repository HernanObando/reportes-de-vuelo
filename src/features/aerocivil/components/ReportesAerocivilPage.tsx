import { useState } from 'react'
import { diasDelMes } from '@/domain/horas'
import { NOMBRES_DE_MES } from '@/domain/reportesAerocivil'
import { formatearDuracion, MINUTOS_POR_DIA } from '@/domain/tiempos'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { useHoy } from '@/shared/hooks/useHoy'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  Boton,
  Cargando,
  CampoTexto,
  EstadoVacio,
  InsigniaAlerta,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import {
  useDatosDeReportes,
  useDescargarReporte,
  useVistaPrevia,
  type VistaPrevia,
} from '../hooks/useReportesAerocivil'
import type { LibroAerocivil } from '../types'
import estilos from './aerocivil.module.css'

const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/

const LIBROS: { libro: LibroAerocivil; etiqueta: string; descripcion: string }[] = [
  {
    libro: 'control',
    etiqueta: 'Control de vuelos',
    descripcion: 'Una hoja por aeronave con los vuelos de enero al mes elegido.',
  },
  {
    libro: 'horas',
    etiqueta: 'Horas de pilotos',
    descripcion: 'Horas por día, total del mes, semanas y nivel de fatiga (enero al mes elegido).',
  },
  {
    libro: 'cumplida',
    etiqueta: 'Programación cumplida',
    descripcion: 'La que se reporta a la Aerocivil: el libro del año, una hoja por mes.',
  },
  {
    libro: 'programada',
    etiqueta: 'Programación programada',
    descripcion: 'La programación planeada: el libro del año, una hoja por mes.',
  },
]

/** Fracción del día (valor de Excel) → "H:MM". */
const duracion = (fraccion: number): string =>
  formatearDuracion(Math.round(fraccion * MINUTOS_POR_DIA))

function nombreDelMes(anioMes: string): string {
  return `${NOMBRES_DE_MES[Number(anioMes.slice(5, 7)) - 1].toLowerCase()} de ${anioMes.slice(0, 4)}`
}

function VistaDelMes({ vista, mes }: { vista: VistaPrevia; mes: string }) {
  const n = diasDelMes(mes)
  const dias = Array.from({ length: n }, (_, i) => i + 1)
  const enElMes = nombreDelMes(mes)
  return (
    <>
      <Tarjeta titulo={`Vuelos de ${enElMes}`}>
        {vista.vuelos.length === 0 ? (
          <EstadoVacio titulo={`No hay vuelos registrados en ${enElMes}.`} />
        ) : (
          <Tabla etiqueta="Tabla de vuelos del mes">
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Hoja N°</th>
                <th scope="col">Matrícula</th>
                <th scope="col">Origen</th>
                <th scope="col">Destino</th>
                <th scope="col">Tiempo total</th>
                <th scope="col">Tiempo de vuelo</th>
                <th scope="col">Piloto</th>
                <th scope="col">Copiloto</th>
              </tr>
            </thead>
            <tbody>
              {vista.vuelos.map((v, i) => (
                <tr key={i}>
                  <td>{fechaParaMostrar(v.fecha)}</td>
                  <td>{v.hoja}</td>
                  <td>{v.matricula}</td>
                  <td>{v.origen}</td>
                  <td>{v.destino}</td>
                  <td className={estilos.numero}>{duracion(v.tiempoTotal)}</td>
                  <td className={estilos.numero}>{duracion(v.tiempoVuelo)}</td>
                  <td>{v.piloto}</td>
                  <td>{v.copiloto}</td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>

      <Tarjeta titulo={`Horas por piloto · ${enElMes}`}>
        <p className={estilos.nota}>
          Tiempo total (encendido a apagado). Nivel de fatiga: el más exigido de los 5 límites al
          último día del mes (día, quincena, mes, trimestre y año).
        </p>
        {vista.horas.length === 0 ? (
          <EstadoVacio titulo={`Ningún piloto tiene horas en ${enElMes}.`} />
        ) : (
          <Tabla etiqueta="Tabla de horas por piloto">
            <thead>
              <tr>
                <th scope="col">Piloto</th>
                <th scope="col">Semana 1</th>
                <th scope="col">Semana 2</th>
                <th scope="col">Semana 3</th>
                <th scope="col">Semana 4</th>
                <th scope="col">Total del mes</th>
                <th scope="col">Nivel de fatiga</th>
              </tr>
            </thead>
            <tbody>
              {vista.horas.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className={estilos.nombre}>
                    {p.nombre}
                  </th>
                  {p.semanasMin.map((m, j) => (
                    <td key={j} className={estilos.numero}>
                      {formatearDuracion(m)}
                    </td>
                  ))}
                  <td className={estilos.numero}>{formatearDuracion(p.totalMin)}</td>
                  <td>
                    <InsigniaAlerta nivel={p.nivel.estado}>{p.textoFatiga}</InsigniaAlerta>
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>

      <Tarjeta titulo={`Programación cumplida · ${enElMes}`}>
        {vista.cumplida.length === 0 ? (
          <EstadoVacio titulo={`No hay programación en ${enElMes}.`} />
        ) : (
          <Tabla etiqueta="Tabla de programación cumplida">
            <thead>
              <tr>
                <th scope="col">Piloto</th>
                {dias.map((d) => (
                  <th key={d} scope="col" className={estilos.dia}>
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {vista.cumplida.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className={estilos.nombre}>
                    {p.nombre}
                  </th>
                  {p.letras.map((letra, j) => (
                    <td key={j} className={estilos.dia}>
                      {letra}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </>
  )
}

/**
 * Dirección → Aerocivil → Reportes (Fase 7.1, director y admin): los tres libros mensuales
 * para la Aerocivil llenando las plantillas de la compañía, y la vista previa del mes.
 */
export function ReportesAerocivilPage() {
  const hoy = useHoy()
  const [mesElegido, setMesElegido] = useState<string | null>(null)
  const mes = mesElegido !== null && MES_VALIDO.test(mesElegido) ? mesElegido : hoy.slice(0, 7)
  const anio = Number(mes.slice(0, 4))

  const consulta = useDatosDeReportes(anio)
  const vista = useVistaPrevia(consulta.data, mes)
  const descargar = useDescargarReporte()
  const [enCurso, setEnCurso] = useState<LibroAerocivil | null>(null)
  const { avisar } = useAvisos()

  async function bajar(libro: LibroAerocivil) {
    if (!consulta.data) return
    setEnCurso(libro)
    try {
      const archivo = await descargar.mutateAsync({ libro, anioMes: mes, datos: consulta.data })
      avisar('exito', `Se descargó ${archivo.nombre}.`)
      for (const aviso of archivo.avisos) avisar('info', aviso)
    } catch (error) {
      avisar('error', mensajeDeError(error))
    } finally {
      setEnCurso(null)
    }
  }

  return (
    <>
      <Tarjeta titulo="Aerocivil · Reportes">
        <p className={estilos.nota}>
          Libros mensuales en Excel con las plantillas de la compañía: solo se escriben los datos;
          colores, letras y formatos son los de la plantilla. Ábrelos en Excel para que se
          recalculen las fórmulas.
        </p>
        <div className={estilos.mes}>
          <CampoTexto
            etiqueta="Mes"
            type="month"
            value={mesElegido ?? mes}
            onChange={(e) => setMesElegido(e.target.value)}
          />
        </div>
        <ul className={estilos.libros} aria-label="Libros para descargar">
          {LIBROS.map((l) => (
            <li key={l.libro} className={estilos.libro}>
              <Boton
                onClick={() => void bajar(l.libro)}
                disabled={!consulta.isSuccess || (enCurso !== null && enCurso !== l.libro)}
                cargando={enCurso === l.libro}
                textoCargando="Generando…"
              >
                {`Descargar ${l.etiqueta.toLowerCase()}`}
              </Boton>
              <p className={estilos.descripcion}>{l.descripcion}</p>
            </li>
          ))}
        </ul>
      </Tarjeta>

      {consulta.isPending && <Cargando texto="Cargando los datos del año…" />}
      {consulta.isError && (
        <MensajeError
          titulo="No se pudieron cargar los datos de los reportes"
          mensaje={mensajeDeError(consulta.error)}
          alReintentar={() => void consulta.refetch()}
        />
      )}
      {vista && <VistaDelMes vista={vista} mes={mes} />}
    </>
  )
}
