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
 * - Aeronaves sin hoja en la plantilla: sus vuelos no salen y se avisa (decisión de Darío).
 */
import {
  matriculaDeHoja,
  normalizarMatricula,
  textoDeRevision,
  type EncabezadoPlantilla,
  type FilaDeControl,
} from '@/domain/reportesAerocivil'
import { letraDeColumna, LibroExcel, type HojaExcel, type ResultadoLibro } from './libroExcel'

const HOJA_RESUMEN = 'Resumen Vuelos'
const TABLA_RESUMEN = 'DatosConsolidados'
const HOJA_TABLERO = 'DASHBOARD'
/** Fila de encabezados de la tabla de cada aeronave; los vuelos van desde la siguiente. */
const FILA_ENCABEZADO_AERONAVE = 11
/** Columnas A (1) a R (18) de la tabla de vuelos. */
const COLUMNAS = 18

export interface DatosLibroControl {
  encabezado: EncabezadoPlantilla
  /** Vuelos del año hasta el mes elegido (de `filasDeControl`). */
  filas: FilaDeControl[]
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
  const lista = filas.length > 0 ? filas : [Array<Celda>(COLUMNAS).fill(null)]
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
  hoja.numero('I2', datos.generadoSerial)
  hoja.texto('I5', datos.encabezado.codigo)
  hoja.texto('I6', textoDeRevision(datos.encabezado))
  const formulas = {
    mes: hoja.formula(`D${primera}`) || null,
    total: hoja.formula(`K${primera}`) || null,
    vuelo: hoja.formula(`N${primera}`) || null,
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
  const hoja = await libro.hoja(HOJA_RESUMEN)
  const estilos = hoja.estilosDeFila(2)
  const modelo = hoja.modeloDeFila(2)
  hoja.borrarColumnasDesdeFila(2, COLUMNAS)
  const sinFormulas = { mes: null, total: null, vuelo: null }
  const ultima = escribirFilas(
    hoja,
    2,
    filas.map((f, i) => celdasDelVuelo(f, i + 1, sinFormulas)),
    estilos,
    modelo,
  )
  hoja.ajustarDimension()
  LibroExcel.ajustarTabla(await libro.tablaDeHoja(hoja, TABLA_RESUMEN), ultima)
}

export async function generarLibroControl(
  plantilla: ArrayBuffer | Uint8Array,
  datos: DatosLibroControl,
): Promise<ResultadoLibro> {
  const libro = await LibroExcel.abrir(plantilla)
  const conHoja = new Set<string>()
  const incluidas: FilaDeControl[] = []
  const nombres = libro.nombresDeHojas()
  for (const nombre of nombres) {
    const matricula = matriculaDeHoja(nombre)
    if (!matricula) continue
    conHoja.add(matricula)
  }
  for (const nombre of nombres) {
    const matricula = matriculaDeHoja(nombre)
    if (!matricula) continue
    const filas = datos.filas.filter((f) => normalizarMatricula(f.matricula) === matricula)
    await llenarAeronave(libro, await libro.hoja(nombre), filas, datos)
  }
  // Resumen en el orden de los vuelos (fecha y encendido), solo de aeronaves con hoja.
  incluidas.push(...datos.filas.filter((f) => conHoja.has(normalizarMatricula(f.matricula))))
  if (nombres.includes(HOJA_RESUMEN)) await llenarResumen(libro, incluidas)
  if (nombres.includes(HOJA_TABLERO)) {
    const tablero = await libro.hoja(HOJA_TABLERO)
    tablero.texto('B3', `Última actualización: ${datos.generadoTexto}`)
  }

  const sinHoja = [
    ...new Set(
      datos.filas.map((f) => f.matricula).filter((m) => !conHoja.has(normalizarMatricula(m))),
    ),
  ]
  const avisos =
    sinHoja.length > 0
      ? [
          `Aeronaves sin hoja en la plantilla (sus vuelos no salen en el libro): ${sinHoja.join(', ')}.`,
        ]
      : []
  return { datos: await libro.generar(), avisos }
}
