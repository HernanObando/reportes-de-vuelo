import { useState } from 'react'
import { DESTINATARIO_DE_ESTADISTICA } from '@/domain/cartas'
import { diasDelMes } from '@/domain/horas'
import { NOMBRES_DE_MES } from '@/domain/reportesAerocivil'
import { formatearDuracion, MINUTOS_POR_DIA } from '@/domain/tiempos'
import {
  useFirmarConContrasena,
  useIncluirFirma,
  type FirmaDescargada,
} from '@/features/configuracion'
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
  useArchivoMensual,
  useCartaDeEstadistica,
  useDatosDeReportes,
  useDescargarPdf,
  useDescargarReporte,
  useVistaPrevia,
  type VistaPrevia,
} from '../hooks/useReportesAerocivil'
import {
  ETIQUETA_DE_ARCHIVO,
  type LibroAerocivil,
  type LibroPdf,
  type MesArchivado,
} from '../types'
import estilos from './aerocivil.module.css'
import { CampoDestinatario } from './CampoDestinatario'
import { momentoParaMostrar, tituloDelMes } from './formato'
import { ListaDeArchivados, type GrupoDeArchivos } from './ListaDeArchivados'

const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/

const LIBROS: {
  libro: LibroAerocivil
  etiqueta: string
  descripcion: string
  /** El PDF de ese libro (la programación programada no tiene PDF). */
  pdf: LibroPdf | null
}[] = [
  {
    libro: 'control',
    etiqueta: 'Control de vuelos',
    descripcion: 'Una hoja por aeronave con los vuelos de enero al mes elegido.',
    pdf: 'control',
  },
  {
    libro: 'horas',
    etiqueta: 'Horas de pilotos',
    descripcion: 'Horas por día, total del mes, semanas y nivel de fatiga (enero al mes elegido).',
    pdf: 'horas',
  },
  {
    libro: 'cumplida',
    etiqueta: 'Programación cumplida',
    descripcion: 'La que se reporta a la Aerocivil: el libro del año, una hoja por mes.',
    pdf: 'cumplida',
  },
  {
    libro: 'programada',
    etiqueta: 'Programación programada',
    descripcion: 'La programación planeada: el libro del año, una hoja por mes.',
    pdf: null,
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

/** Botón «PDF» de un libro, al lado del de Excel. El nombre accesible dice qué descarga. */
function BotonPdf({
  libro,
  etiqueta,
  enCurso,
  habilitado,
  alPedir,
}: {
  libro: LibroPdf
  etiqueta: string
  enCurso: string | null
  habilitado: boolean
  alPedir: (libro: LibroPdf) => void
}) {
  const clave = `${libro}-pdf`
  return (
    <Boton
      variante="secundario"
      aria-label={`Descargar ${etiqueta.toLowerCase()} en PDF`}
      onClick={() => alPedir(libro)}
      disabled={!habilitado || (enCurso !== null && enCurso !== clave)}
      cargando={enCurso === clave}
      textoCargando="Generando PDF…"
    >
      PDF
    </Boton>
  )
}

/** Meses archivados → grupos de la lista (un PDF por tipo). */
function gruposDelArchivo(meses: readonly MesArchivado[]): GrupoDeArchivos[] {
  return meses
    .filter((m) => m.archivos.length > 0)
    .map((m) => ({
      titulo: tituloDelMes(m.anioMes),
      archivos: m.archivos.map((a) => ({
        clave: a.ruta,
        etiqueta: ETIQUETA_DE_ARCHIVO[a.tipo],
        detalle: `generado el ${momentoParaMostrar(a.generadoEn)}`,
        nombre: a.nombre,
        ruta: a.ruta,
      })),
    }))
}

function ArchivoDeReportes() {
  const archivo = useArchivoMensual()
  return (
    <Tarjeta titulo="Archivo de reportes">
      <p className={estilos.nota}>
        Cada PDF que se descarga aquí queda guardado por mes. Si se vuelve a generar, reemplaza al
        anterior del mismo tipo y mes, y se actualiza la foto de la estadística del mes. Aquí se
        guarda siempre la versión sin firma.
      </p>
      {archivo.isPending && <Cargando texto="Cargando el archivo…" />}
      {archivo.isError && (
        <MensajeError
          titulo="No se pudo cargar el archivo"
          mensaje={mensajeDeError(archivo.error)}
          alReintentar={() => void archivo.refetch()}
        />
      )}
      {archivo.isSuccess &&
        (gruposDelArchivo(archivo.data).length === 0 ? (
          <EstadoVacio titulo="Todavía no hay reportes archivados." />
        ) : (
          <ListaDeArchivados
            etiqueta="Reportes archivados por mes"
            grupos={gruposDelArchivo(archivo.data)}
          />
        ))}
    </Tarjeta>
  )
}

/**
 * Dirección → Aerocivil → Reportes (Fases 7.1 a 7.3, director y admin): los libros mensuales
 * para la Aerocivil llenando las plantillas de la compañía, en Excel y en PDF, la carta de
 * estadística del mes, el archivo de los PDF y la vista previa del mes.
 */
export function ReportesAerocivilPage() {
  const hoy = useHoy()
  const [mesElegido, setMesElegido] = useState<string | null>(null)
  const mes = mesElegido !== null && MES_VALIDO.test(mesElegido) ? mesElegido : hoy.slice(0, 7)
  const anio = Number(mes.slice(0, 4))

  const consulta = useDatosDeReportes(anio)
  const vista = useVistaPrevia(consulta.data, mes)
  const descargar = useDescargarReporte()
  const descargarPdf = useDescargarPdf()
  const carta = useCartaDeEstadistica()
  /** Destinatario de la carta; null: el de Configuración (sin editar). */
  const [destinatario, setDestinatario] = useState<string | null>(null)
  const destinatarioPorDefecto =
    consulta.data?.compania.destinatarioEstadistica?.trim() || DESTINATARIO_DE_ESTADISTICA
  /** Descarga en curso: "control" (Excel), "control-pdf" o "carta". */
  const [enCurso, setEnCurso] = useState<string | null>(null)
  const { avisar } = useAvisos()

  // Firma del Director de operaciones (Fase 9.3c): una casilla por documento con firma. El admin
  // no la ve y genera los documentos sin firma.
  const firmar = useFirmarConContrasena()
  const firmaHoras = useIncluirFirma()
  const firmaCumplida = useIncluirFirma()
  const firmaProgramada = useIncluirFirma()
  const firmaCarta = useIncluirFirma()
  const casillaDe: Partial<Record<LibroAerocivil, ReturnType<typeof useIncluirFirma>>> = {
    horas: firmaHoras,
    cumplida: firmaCumplida,
    programada: firmaProgramada,
  }
  const conTuFirma = (firma?: FirmaDescargada) => (firma ? ' con tu firma' : '')
  /** El archivo de reportes guarda siempre la versión sin firma (ADR-0022). */
  const quedoEnElArchivo = (nombre: string, firma?: FirmaDescargada) =>
    firma
      ? `Se descargó ${nombre} con tu firma. En el archivo quedó la versión sin firma.`
      : `Se descargó ${nombre} y quedó en el archivo.`

  /**
   * Con firma, primero la contraseña (si falla, no se firma; el error queda en el diálogo); sin
   * firma, como siempre.
   */
  function ejecutar(
    conFirma: boolean,
    titulo: string,
    tarea: (firma?: FirmaDescargada) => Promise<void>,
  ) {
    if (conFirma) firmar.pedir(tarea, titulo)
    else tarea().catch((error: unknown) => avisar('error', mensajeDeError(error)))
  }

  async function tareaBajar(libro: LibroAerocivil, firma?: FirmaDescargada) {
    if (!consulta.data) return
    setEnCurso(libro)
    try {
      const archivo = await descargar.mutateAsync({
        libro,
        anioMes: mes,
        datos: consulta.data,
        firma,
      })
      avisar('exito', `Se descargó ${archivo.nombre}${conTuFirma(firma)}.`)
      for (const aviso of archivo.avisos) avisar('info', aviso)
    } finally {
      setEnCurso(null)
    }
  }

  async function tareaBajarPdf(libro: LibroPdf, firma?: FirmaDescargada) {
    if (!consulta.data) return
    setEnCurso(`${libro}-pdf`)
    try {
      const resultado = await descargarPdf.mutateAsync({
        libro,
        anioMes: mes,
        datos: consulta.data,
        firma,
      })
      if (resultado.tipo === 'sin_datos') {
        avisar('info', resultado.mensaje)
        return
      }
      if (resultado.errorAlArchivar) avisar('error', resultado.errorAlArchivar)
      else avisar('exito', quedoEnElArchivo(resultado.archivo.nombre, firma))
      for (const aviso of resultado.archivo.avisos) avisar('info', aviso)
    } finally {
      setEnCurso(null)
    }
  }

  async function tareaBajarCarta(firma?: FirmaDescargada) {
    if (!consulta.data) return
    setEnCurso('carta')
    try {
      const { archivo, errorAlArchivar } = await carta.mutateAsync({
        anioMes: mes,
        datos: consulta.data,
        destinatario: destinatario ?? destinatarioPorDefecto,
        firma,
      })
      if (errorAlArchivar) avisar('error', errorAlArchivar)
      else avisar('exito', quedoEnElArchivo(archivo.nombre, firma))
    } finally {
      setEnCurso(null)
    }
  }

  const etiquetaDe = (libro: LibroAerocivil) =>
    LIBROS.find((l) => l.libro === libro)?.etiqueta.toLowerCase() ?? ''
  const bajar = (libro: LibroAerocivil) =>
    ejecutar(Boolean(casillaDe[libro]?.incluir), `Firmar ${etiquetaDe(libro)} (Excel)`, (f) =>
      tareaBajar(libro, f),
    )
  const bajarPdf = (libro: LibroPdf) =>
    ejecutar(Boolean(casillaDe[libro]?.incluir), `Firmar ${etiquetaDe(libro)} (PDF)`, (f) =>
      tareaBajarPdf(libro, f),
    )
  const bajarCarta = () =>
    ejecutar(firmaCarta.incluir, 'Firmar la carta de estadística', (f) => tareaBajarCarta(f))

  return (
    <>
      <Tarjeta titulo="Aerocivil · Reportes">
        <p className={estilos.nota}>
          Libros mensuales en Excel con las plantillas de la compañía: solo se escriben los datos;
          colores, letras y formatos son los de la plantilla. Ábrelos en Excel para que se
          recalculen las fórmulas. El PDF es el mismo libro listo para enviar: control de vuelos en
          A3 horizontal (una sección por aeronave con vuelos), horas y programación cumplida en
          carta horizontal.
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
              <div className={estilos.botones}>
                <Boton
                  onClick={() => bajar(l.libro)}
                  disabled={!consulta.isSuccess || (enCurso !== null && enCurso !== l.libro)}
                  cargando={enCurso === l.libro}
                  textoCargando="Generando…"
                >
                  {`Descargar ${l.etiqueta.toLowerCase()}`}
                </Boton>
                {l.pdf && (
                  <BotonPdf
                    libro={l.pdf}
                    etiqueta={l.etiqueta}
                    enCurso={enCurso}
                    habilitado={consulta.isSuccess}
                    alPedir={(libro) => bajarPdf(libro)}
                  />
                )}
              </div>
              <p className={estilos.descripcion}>{l.descripcion}</p>
              {casillaDe[l.libro]?.casilla}
            </li>
          ))}
        </ul>
      </Tarjeta>

      <Tarjeta titulo={`Carta de estadística · ${nombreDelMes(mes)}`}>
        <p className={estilos.nota}>
          Informe estadístico mensual de operaciones de vuelo en PDF, con la carta de la compañía:
          vuelos, tiempo total, tiempo de vuelo, visual e instrumentos, y tablas por aeronave, por
          tipo de vuelo y por tripulante.
        </p>
        <CampoDestinatario
          valor={destinatario ?? destinatarioPorDefecto}
          alCambiar={setDestinatario}
          ayuda="Un renglón por línea. Por defecto, el destinatario de Configuración."
        />
        {firmaCarta.casilla}
        <Boton
          onClick={() => bajarCarta()}
          disabled={!consulta.isSuccess || (enCurso !== null && enCurso !== 'carta')}
          cargando={enCurso === 'carta'}
          textoCargando="Generando carta…"
        >
          Descargar carta de estadística (PDF)
        </Boton>
      </Tarjeta>

      <ArchivoDeReportes />

      {consulta.isPending && <Cargando texto="Cargando los datos del año…" />}
      {consulta.isError && (
        <MensajeError
          titulo="No se pudieron cargar los datos de los reportes"
          mensaje={mensajeDeError(consulta.error)}
          alReintentar={() => void consulta.refetch()}
        />
      )}
      {vista && <VistaDelMes vista={vista} mes={mes} />}
      {firmar.dialogo}
    </>
  )
}
