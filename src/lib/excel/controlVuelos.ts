/**
 * Libro CONTROL DE VUELOS sobre la plantilla de la compañía (Fase 7.1). Prototipo:
 * `fillControl`, `ctlRows` y `fRow`.
 *
 * - Una hoja por aeronave de la plantilla (la matrícula sale del nombre de la hoja, p. ej.
 *   "… HK-5429"): fecha de generación (I2), código (I5) y revisión (I6) de Configuración, y
 *   la tabla con los vuelos del año hasta el mes elegido desde la fila 12. Las columnas Mes,
 *   Tiempo Total y Tiempo de Vuelo conservan las fórmulas de la tabla de la plantilla.
 * - «Resumen Vuelos»: los mismos vuelos en la tabla DatosConsolidados (columnas A–R).
 * - DASHBOARD: «Última actualización» con la fecha y hora de generación.
 * - Aeronaves sin hoja en la plantilla (activas o con vuelos): se agrega una hoja copiando la
 *   primera hoja de aeronave de la plantilla, con su tabla y formato, llamada "<modelo>
 *   <matrícula>" y ubicada después de las demás (decisión de Darío). Se avisa cuáles.
 */
import { PLANTILLA_CONTROL } from '@/domain/plantillas'
import {
  matriculaDeHoja,
  nombreDeHojaDeAeronave,
  normalizarMatricula,
  textoDeRevision,
  type EncabezadoPlantilla,
  type FilaDeControl,
} from '@/domain/reportesAerocivil'
import {
  ErrorDePlantilla,
  letraDeColumna,
  LibroExcel,
  type HojaExcel,
  type ResultadoLibro,
} from './libroExcel'

/** Celdas de la plantilla (mapa de plantillas, ADR-0012). */
const MAPA = PLANTILLA_CONTROL
/** Fila de encabezados de la tabla de cada aeronave; los vuelos van desde la siguiente. */
export const FILA_ENCABEZADO_AERONAVE = MAPA.aeronave.filaEncabezado
/** Columnas A (1) a R (18) de la tabla de vuelos. */
export const COLUMNAS_DE_VUELOS = MAPA.aeronave.columnas

export interface DatosLibroControl {
  encabezado: EncabezadoPlantilla
  /** Vuelos del año hasta el mes elegido (de `filasDeControl`). */
  filas: FilaDeControl[]
  /** Aeronaves que llevan hoja (de `aeronavesDelControl`): si no tienen, se agrega. */
  aeronaves: { matricula: string; modelo: string | null }[]
  /** Fecha de generación como número de serie de Excel (celda I2 de cada aeronave). */
  generadoSerial: number
  /** Fecha y hora de generación para el DASHBOARD ("05/12/2026 14:30"). */
  generadoTexto: string
}

type Celda =
  number | string | null | { formula: string | null; valor: number | string; usarFormula: boolean }

/** Celdas A–R de un vuelo. `formulas` son las de la tabla (Mes, Tiempo Total, Tiempo de Vuelo). */
function celdasDelVuelo(
  f: FilaDeControl,
  numero: number,
  formulas: { mes: string | null; total: string | null; vuelo: string | null },
): Celda[] {
  return [
    numero,
    f.hoja === '' ? null : f.hoja,
    f.fechaSerial,
    { formula: formulas.mes, valor: f.mes, usarFormula: true },
    f.equipo,
    f.matricula,
    f.origen,
    f.destino,
    f.taxiIn,
    f.taxiOut,
    // Sin horas no hay resta posible: va el tiempo guardado, sin fórmula.
    {
      formula: formulas.total,
      valor: f.tiempoTotal,
      usarFormula: f.taxiIn !== null && f.taxiOut !== null,
    },
    f.despegue,
    f.aterrizaje,
    {
      formula: formulas.vuelo,
      valor: f.tiempoVuelo,
      usarFormula: f.despegue !== null && f.aterrizaje !== null,
    },
    f.piloto,
    f.copiloto,
    f.operador,
    f.observaciones,
  ]
}

/**
 * Escribe las filas desde `primeraFila` con el estilo de la fila modelo (la primera fila de
 * datos de la plantilla). Si no hay vuelos deja una fila vacía (la tabla necesita una).
 * Devuelve la última fila escrita.
 */
function escribirFilas(
  hoja: HojaExcel,
  primeraFila: number,
  filas: readonly Celda[][],
  estilos: Map<number, number | null>,
  modelo: Element | undefined,
): number {
  const lista = filas.length > 0 ? filas : [Array<Celda>(COLUMNAS_DE_VUELOS).fill(null)]
  lista.forEach((celdas, i) => {
    const r = primeraFila + i
    hoja.crearFila(r, modelo)
    celdas.forEach((c, j) => {
      const ref = `${letraDeColumna(j + 1)}${r}`
      const estilo = estilos.get(j + 1) ?? null
      if (c !== null && typeof c === 'object') {
        if (c.usarFormula && c.formula) hoja.formulaConValor(ref, c.formula, c.valor, estilo)
        else hoja.valor(ref, c.valor, estilo)
      } else if (c === null || c === '') {
        hoja.vaciar(ref, estilo)
      } else {
        hoja.valor(ref, c, estilo)
      }
    })
  })
  return primeraFila + lista.length - 1
}

async function llenarAeronave(
  libro: LibroExcel,
  hoja: HojaExcel,
  filas: readonly FilaDeControl[],
  datos: DatosLibroControl,
): Promise<void> {
  const primera = FILA_ENCABEZADO_AERONAVE + 1
  const celdas = MAPA.aeronave
  hoja.numero(celdas.celdaFechaDeGeneracion, datos.generadoSerial)
  hoja.texto(celdas.celdaCodigo, datos.encabezado.codigo)
  hoja.texto(celdas.celdaRevision, textoDeRevision(datos.encabezado))
  const formulas = {
    mes: hoja.formula(`${celdas.columnaMes}${primera}`) || null,
    total: hoja.formula(`${celdas.columnaTiempoTotal}${primera}`) || null,
    vuelo: hoja.formula(`${celdas.columnaTiempoDeVuelo}${primera}`) || null,
  }
  const estilos = hoja.estilosDeFila(primera)
  const modelo = hoja.modeloDeFila(primera)
  hoja.borrarFilasDesde(primera)
  const ultima = escribirFilas(
    hoja,
    primera,
    filas.map((f) => celdasDelVuelo(f, f.numeroEnAeronave, formulas)),
    estilos,
    modelo,
  )
  hoja.ajustarDimension()
  LibroExcel.ajustarTabla(await libro.tablaDeHoja(hoja), ultima)
}

async function llenarResumen(libro: LibroExcel, filas: readonly FilaDeControl[]): Promise<void> {
  const { hoja: nombre, tabla, filaModelo } = MAPA.resumen
  const hoja = await libro.hoja(nombre)
  const estilos = hoja.estilosDeFila(filaModelo)
  const modelo = hoja.modeloDeFila(filaModelo)
  hoja.borrarColumnasDesdeFila(filaModelo, COLUMNAS_DE_VUELOS)
  const sinFormulas = { mes: null, total: null, vuelo: null }
  const ultima = escribirFilas(
    hoja,
    filaModelo,
    filas.map((f, i) => celdasDelVuelo(f, i + 1, sinFormulas)),
    estilos,
    modelo,
  )
  hoja.ajustarDimension()
  LibroExcel.ajustarTabla(await libro.tablaDeHoja(hoja, tabla), ultima)
}

/**
 * Agrega una hoja por cada aeronave sin hoja en la plantilla, copiando la primera hoja de
 * aeronave (antes de llenarla: la copia sale de la plantilla). Devuelve las hojas de aeronave
 * (nombre → matrícula sin guion) y la lista de las agregadas para el aviso.
 */
async function hojasDeAeronaves(
  libro: LibroExcel,
  aeronaves: DatosLibroControl['aeronaves'],
): Promise<{ hojas: Map<string, string>; agregadas: string[] }> {
  const hojas = new Map<string, string>()
  for (const nombre of libro.nombresDeHojas()) {
    const matricula = matriculaDeHoja(nombre)
    if (matricula) hojas.set(nombre, matricula)
  }
  const agregadas: string[] = []
  const conHoja = new Set(hojas.values())
  const faltan = aeronaves.filter((a) => !conHoja.has(normalizarMatricula(a.matricula)))
  if (faltan.length === 0) return { hojas, agregadas }
  const nombres = [...hojas.keys()]
  if (nombres.length === 0) {
    throw new ErrorDePlantilla('La plantilla no tiene una hoja de aeronave para copiar.')
  }
  let anterior = nombres[nombres.length - 1]
  for (const a of faltan) {
    const nombre = nombreDeHojaDeAeronave(a.matricula, a.modelo, libro.nombresDeHojas())
    await libro.clonarHoja(nombres[0], nombre, anterior)
    hojas.set(nombre, normalizarMatricula(a.matricula))
    agregadas.push(`«${nombre}»`)
    anterior = nombre
  }
  return { hojas, agregadas }
}

/** Hoja de una aeronave en el libro generado y cuántos vuelos lleva (para el PDF, Fase 7.2). */
export interface HojaDeAeronave {
  hoja: string
  vuelos: number
}

export interface ResultadoControl extends ResultadoLibro {
  /** Hojas de aeronave en el orden del libro. */
  hojasDeAeronaves: HojaDeAeronave[]
}

export async function generarLibroControl(
  plantilla: ArrayBuffer | Uint8Array,
  datos: DatosLibroControl,
): Promise<ResultadoControl> {
  const libro = await LibroExcel.abrir(plantilla)
  const { hojas, agregadas } = await hojasDeAeronaves(libro, datos.aeronaves)
  const hojasDeAeronave: HojaDeAeronave[] = []
  for (const [nombre, matricula] of hojas) {
    const filas = datos.filas.filter((f) => normalizarMatricula(f.matricula) === matricula)
    await llenarAeronave(libro, await libro.hoja(nombre), filas, datos)
    hojasDeAeronave.push({ hoja: nombre, vuelos: filas.length })
  }
  const orden = libro.nombresDeHojas()
  hojasDeAeronave.sort((a, b) => orden.indexOf(a.hoja) - orden.indexOf(b.hoja))
  const nombres = libro.nombresDeHojas()
  // Resumen con todos los vuelos, en su orden (fecha y encendido).
  if (nombres.includes(MAPA.resumen.hoja)) await llenarResumen(libro, datos.filas)
  if (nombres.includes(MAPA.tablero.hoja)) {
    const tablero = await libro.hoja(MAPA.tablero.hoja)
    tablero.texto(MAPA.tablero.celdaActualizacion, `Última actualización: ${datos.generadoTexto}`)
  }

  const conHoja = new Set(hojas.values())
  const sinHoja = [
    ...new Set(
      datos.filas.map((f) => f.matricula).filter((m) => !conHoja.has(normalizarMatricula(m))),
    ),
  ]
  const avisos: string[] = []
  if (agregadas.length > 0) {
    avisos.push(`Se agregó una hoja para las aeronaves que no tenían: ${agregadas.join(', ')}.`)
  }
  if (sinHoja.length > 0) {
    avisos.push(
      `Vuelos sin hoja de aeronave (solo salen en «Resumen Vuelos»): ${sinHoja.map((m) => m || 'sin matrícula').join(', ')}.`,
    )
  }
  return { datos: await libro.generar(), avisos, hojasDeAeronaves: hojasDeAeronave }
}
