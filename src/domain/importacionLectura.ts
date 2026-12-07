/**
 * Importación de los Excel anteriores de la compañía (Fase 8.2, ADR-0014): interpretación de las
 * hojas ya leídas (cuadrículas de celdas) de los tres libros — CONTROL DE VUELOS, HORAS DIARIAS
 * QUINCENALES Y MENSUALES PILOTOS y PROGRAMACIÓN PILOTOS —. Referencia del prototipo:
 * «Aerocivil → Importar archivos de Excel» de docs/legacy/reportes_vuelo.html (`parseSheet`,
 * `parseControl`, `nrm`, `pkey`, `tipoDe`, `MAPC`); posiciones de celdas: mapa de plantillas.
 *
 * Aquí solo se LEE: no se consulta la base ni se decide qué se carga (eso es de `importacion.ts`).
 * Funciones puras: sin React, sin E/S. Las fechas son "AAAA-MM-DD" de Colombia; las horas "HH:MM".
 *
 * DIFERENCIAS INTENCIONALES CON EL PROTOTIPO:
 * - Horas: se leen solo las filas de pilotos de la plantilla (5 por hoja; debajo está el resumen
 *   semanal, que no son horas diarias). El prototipo leía 6 filas.
 * - Programación: una letra desconocida no se convierte en «blanco» como hacía el prototipo: se avisa
 *   y no se carga. «V/E» (VUELO/ESCUELA) se importa como «vuelo» (decisión P12, igual que `programacion.ts`).
 * - Se rechaza la programación «cumplida»: solo se importa la programada.
 */
import { PLANTILLA_HORAS, PLANTILLA_PROGRAMACION } from './plantillas'
import { LETRA_DE_ESTADO, normalizarMatricula } from './reportesAerocivil'
import { diasDelMes } from './horas'
import type { EstadoProgramacion } from './programacion'
import { MINUTOS_POR_DIA } from './tiempos'

/** Lo que puede tener una celda ya leída. Las fechas llegan como número de serie de Excel. */
export type ValorLeido = string | number | boolean | null

/** Una hoja leída: `filas[fila][columna]`, ambas desde 0 (A1 = `filas[0][0]`). */
export interface HojaLeida {
  nombre: string
  filas: readonly (readonly ValorLeido[])[]
}

export type TipoDeArchivo = 'control' | 'horas' | 'programacion'

// --- Utilidades de texto y de celdas -------------------------------------------------------

const celda = (hoja: HojaLeida, fila: number, columna: number): ValorLeido =>
  hoja.filas[fila]?.[columna] ?? null

/** Texto de una celda sin espacios en los bordes ("" si está vacía). */
export function textoDeCelda(valor: ValorLeido): string {
  return valor === null ? '' : String(valor).trim()
}

/** Marcas combinables de los acentos (U+0300 a U+036F), que quedan sueltas tras `normalize('NFD')`. */
const MARCAS_DE_ACENTO = new RegExp(
  `[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`,
  'g',
)

/** Mayúsculas sin tildes, solo letras y números separados por un espacio ("Cap. Pérez" → "CAP PEREZ"). */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(MARCAS_DE_ACENTO, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
}

/** Antes del nombre, en los libros: "Capt.", "CAP.", "INST." (prototipo `nrm`). */
const TITULOS_DE_TRIPULANTE: ReadonlySet<string> = new Set(['CAPT', 'CAP', 'INST'])

/**
 * Nombre para comparar: sin tildes ni mayúsculas, sin "Capt."/"CAP."/"INST." al inicio y con un
 * solo espacio entre palabras. "Capt. JUAN Pérez" → "JUAN PEREZ".
 */
export function nombreNormalizado(nombre: string): string {
  const palabras = normalizarTexto(nombre).split(' ').filter(Boolean)
  while (palabras.length > 1 && TITULOS_DE_TRIPULANTE.has(palabras[0])) palabras.shift()
  return palabras.join(' ')
}

/** Primera y última palabra del nombre normalizado, para sugerir parecidos (prototipo `pkey`). */
export function claveCorta(nombre: string): string {
  const palabras = nombreNormalizado(nombre).split(' ').filter(Boolean)
  return `${palabras[0] ?? ''}|${palabras[palabras.length - 1] ?? ''}`
}

/** Fecha "AAAA-MM-DD" desde el número de serie de Excel (null si no es una fecha razonable, 2000–2100). */
export function fechaDeSerial(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 36526 || serial >= 73051) return null
  return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000)
    .toISOString()
    .slice(0, 10)
}

/** Fecha de una celda: número de serie o texto "AAAA-MM-DD". null si no es una fecha válida. */
function fechaDeCelda(valor: ValorLeido): string | null {
  if (typeof valor === 'number') return fechaDeSerial(valor)
  const texto = textoDeCelda(valor)
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto)
  if (!m) return null
  const fecha = `${m[1]}-${m[2]}-${m[3]}`
  return fechaDeSerial(Date.parse(`${fecha}T00:00:00Z`) / 86_400_000 + 25_569) === fecha
    ? fecha
    : null
}

const dosCifras = (n: number): string => String(n).padStart(2, '0')

/** Hora "HH:MM" de una celda: fracción del día (se descarta el día si pasa de 1) o texto "H:MM". */
function horaDeCelda(valor: ValorLeido): string | null {
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor) || valor < 0) return null
    const minutos = Math.round((valor % 1) * MINUTOS_POR_DIA) % MINUTOS_POR_DIA
    return `${dosCifras(Math.floor(minutos / 60))}:${dosCifras(minutos % 60)}`
  }
  const m = /^(\d{1,2}):(\d{2})/.exec(textoDeCelda(valor))
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null
  return `${dosCifras(Number(m[1]))}:${m[2]}`
}

/** Duración en minutos de una celda: fracción del día o texto "H:MM" (null si está vacía o no vale). */
export function duracionDeCelda(valor: ValorLeido): number | null {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) && valor >= 0 ? Math.round(valor * MINUTOS_POR_DIA) : null
  }
  const m = /^(\d+):(\d{2})/.exec(textoDeCelda(valor))
  return m && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null
}

const minutosDeHora = (hora: string): number =>
  Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3))

/** Minutos entre dos horas "HH:MM"; si el fin es menor, cruzó la medianoche. */
function diferenciaDeHoras(inicio: string | null, fin: string | null): number | null {
  if (inicio === null || fin === null) return null
  return (minutosDeHora(fin) - minutosDeHora(inicio) + MINUTOS_POR_DIA) % MINUTOS_POR_DIA
}

// --- Detección del tipo de hoja ------------------------------------------------------------

/** Qué es una hoja del libro y, si es de un mes, de cuál. */
export interface HojaDetectada {
  nombre: string
  /** null: no es una hoja de datos (DASHBOARD, LISTA, Hoja1…): se ignora. */
  tipo: TipoDeArchivo | null
  /** "AAAA-MM" de las hojas de HORAS y PROGRAMACIÓN (celda B9); null si no se pudo leer. */
  anioMes: string | null
  /** Hoja de PROGRAMACIÓN CUMPLIDA (no se importa). */
  cumplida: boolean
  /**
   * Tiene la tabla de vuelos pero su nombre no trae la matrícula («Resumen Vuelos» repite todos los
   * vuelos de las hojas de aeronave): se ignora para no leer los vuelos dos veces.
   */
  sinMatricula: boolean
  /** Matrícula (sin guion, en mayúsculas) de una hoja de aeronave de CONTROL; null en las demás. */
  matricula: string | null
}

const COLUMNAS_DEL_TITULO = 16

/** Texto de la primera fila de la hoja (el título del libro está combinado en H1). */
function tituloDeLaHoja(hoja: HojaLeida): string {
  const fila = hoja.filas[0] ?? []
  return normalizarTexto(fila.slice(0, COLUMNAS_DEL_TITULO).map(textoDeCelda).join(' '))
}

/** Índice (desde 0) de la fila de encabezado «Vuelo | Hoja N°» de una hoja de aeronave, o null. */
export function filaDeEncabezadoDeControl(hoja: HojaLeida): number | null {
  const indice = hoja.filas
    .slice(0, 30)
    .findIndex(
      (fila) =>
        normalizarTexto(textoDeCelda(fila[0] ?? null)) === 'VUELO' &&
        normalizarTexto(textoDeCelda(fila[1] ?? null)).includes('HOJA'),
    )
  return indice < 0 ? null : indice
}

/** "AAAA-MM" del primer día de la hoja de un mes (celda B9 de las plantillas), o null. */
function mesDeLaHoja(hoja: HojaLeida): string | null {
  const fecha = fechaDeCelda(celda(hoja, PLANTILLA_HORAS.fechas.filaFecha - 1, 1))
  return fecha === null ? null : fecha.slice(0, 7)
}

/** Matrículas colombianas que se reconocen sin la flota: «HK» o «HJ» seguidas de números. */
const PATRON_MATRICULA_COLOMBIANA = /(H[KJ])-?(\d+)/i

const escaparRegExp = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Matrícula (sin guion, en mayúsculas) de una hoja de aeronave a partir de su nombre (H-03).
 * Primero, una aeronave de la flota cuya matrícula esté en el nombre de la hoja sin importar
 * guiones, espacios ni mayúsculas («E2E-B200 HKE2E1» → «HKE2E1», «C208 hj-1234» → «HJ1234»), como
 * palabra completa (HK900 no cuenta dentro de «HK9001»); si caben varias, la más larga. Si
 * ninguna, una matrícula colombiana «HK»/«HJ» + números aunque no esté en la flota: se lee y la
 * revisión avisa que la aeronave no está registrada. null si el nombre no trae matrícula.
 */
export function matriculaDeLaHoja(
  nombreHoja: string,
  flota: readonly string[] = [],
): string | null {
  const nombre = nombreHoja.toUpperCase()
  const deLaFlota = [...new Set(flota.map(normalizarMatricula))]
    .filter((m) => m !== '')
    .sort((a, b) => b.length - a.length)
    .find((m) => {
      const conSeparadores = [...m].map(escaparRegExp).join('[-\\s]?')
      return new RegExp(`(^|[^A-Z0-9])${conSeparadores}($|[^A-Z0-9])`).test(nombre)
    })
  if (deLaFlota) return deLaFlota
  const m = PATRON_MATRICULA_COLOMBIANA.exec(nombreHoja)
  return m ? `${m[1].toUpperCase()}${m[2]}` : null
}

/** Qué es una hoja. `flota`: matrículas registradas, para reconocer las hojas de aeronave. */
export function clasificarHoja(hoja: HojaLeida, flota: readonly string[] = []): HojaDetectada {
  const base = {
    nombre: hoja.nombre,
    anioMes: null,
    cumplida: false,
    sinMatricula: false,
    matricula: null,
  }
  if (filaDeEncabezadoDeControl(hoja) !== null) {
    const matricula = matriculaDeLaHoja(hoja.nombre, flota)
    return matricula === null
      ? { ...base, tipo: null, sinMatricula: true }
      : { ...base, tipo: 'control', matricula }
  }
  const titulo = tituloDeLaHoja(hoja)
  if (titulo.includes('PROGRAMACION')) {
    return {
      ...base,
      tipo: 'programacion',
      anioMes: mesDeLaHoja(hoja),
      cumplida: titulo.includes('CUMPLID'),
    }
  }
  if (titulo.includes('HORAS')) return { ...base, tipo: 'horas', anioMes: mesDeLaHoja(hoja) }
  return { ...base, tipo: null }
}

export interface ArchivoDetectado {
  /** Tipo del libro; null si no se reconoce o mezcla tipos. */
  tipo: TipoDeArchivo | null
  hojas: HojaDetectada[]
  /** Por qué no se puede importar el archivo (null si se reconoce). */
  problema: string | null
}

export const NOMBRE_DEL_TIPO: Record<TipoDeArchivo, string> = {
  control: 'CONTROL DE VUELOS',
  horas: 'HORAS DIARIAS QUINCENALES Y MENSUALES',
  programacion: 'PROGRAMACIÓN PILOTOS',
}

/** Reconoce qué libro es a partir de sus hojas. */
export function detectarArchivo(
  hojas: readonly HojaLeida[],
  flota: readonly string[] = [],
): ArchivoDetectado {
  const detectadas = hojas.map((h) => clasificarHoja(h, flota))
  const tipos = [...new Set(detectadas.flatMap((h) => (h.tipo === null ? [] : [h.tipo])))]
  if (tipos.length === 0) {
    return {
      tipo: null,
      hojas: detectadas,
      problema:
        'No se reconoce el archivo: no tiene hojas de CONTROL DE VUELOS, de HORAS DIARIAS ni de PROGRAMACIÓN.',
    }
  }
  if (tipos.length > 1) {
    return {
      tipo: null,
      hojas: detectadas,
      problema: `El archivo mezcla tipos de libro (${tipos.map((t) => NOMBRE_DEL_TIPO[t]).join(', ')}): importe un libro por vez.`,
    }
  }
  return { tipo: tipos[0], hojas: detectadas, problema: null }
}

// --- CONTROL DE VUELOS ---------------------------------------------------------------------

/** Un renglón de la tabla de vuelos de una hoja de aeronave. */
export interface VueloLeido {
  hoja: string
  /** Número de fila en Excel (desde 1). */
  fila: number
  /** Columna A «Vuelo»: consecutivo de la aeronave en el libro (null si está vacío). */
  numero: string | null
  numeroHoja: string | null
  /** "AAAA-MM-DD"; null si la celda no es una fecha válida. */
  fecha: string | null
  /** Matrícula sin guion y en mayúsculas (la de la fila, o la de la hoja si la fila no la trae). */
  matricula: string
  origen: string
  destino: string
  encendido: string | null
  apagado: string | null
  despegue: string | null
  aterrizaje: string | null
  totalMin: number | null
  vueloMin: number | null
  piloto: string
  copiloto: string
  operador: string
  observaciones: string
  /** Columnas de combustible, si el archivo las trae (la plantilla actual no las tiene). */
  combustible: { titulo: string; valor: string }[]
  /** Problemas de lectura de esta fila (la fecha o el tiempo total no se pudieron leer…). */
  problemas: string[]
  /** Avisos de lectura (no impiden cargar). */
  avisos: string[]
}

const COLUMNAS_DE_LA_PLANTILLA_DE_CONTROL = 18

/** Valor de "Vuelo" o "Hoja N°": enteros sin ".0"; texto tal cual; null si está vacío. */
function numeroDeCelda(valor: ValorLeido): string | null {
  if (typeof valor === 'number') return String(valor)
  const texto = textoDeCelda(valor)
  return texto === '' ? null : texto
}

/** «N/A» y vacío son «sin operador». */
function operadorDeCelda(valor: ValorLeido): string {
  const texto = textoDeCelda(valor)
  return ['', 'N A', 'NA'].includes(normalizarTexto(texto)) ? '' : texto
}

/** Columnas de combustible del encabezado (fuera de las 18 de la plantilla). */
function columnasDeCombustible(
  encabezado: readonly ValorLeido[],
): { columna: number; titulo: string }[] {
  return encabezado.flatMap((valor, columna) => {
    const titulo = textoDeCelda(valor)
    const texto = normalizarTexto(titulo)
    return columna >= COLUMNAS_DE_LA_PLANTILLA_DE_CONTROL &&
      (texto.includes('COMBUSTIBLE') || texto.includes('FUEL'))
      ? [{ columna, titulo }]
      : []
  })
}

/** Lee los vuelos de una hoja de aeronave de CONTROL DE VUELOS (columnas A–R de la plantilla). */
export function leerVuelos(
  hoja: HojaLeida,
  matriculaPorDefecto: string = matriculaDeLaHoja(hoja.nombre) ?? '',
): VueloLeido[] {
  const encabezado = filaDeEncabezadoDeControl(hoja)
  if (encabezado === null) return []
  const combustibles = columnasDeCombustible(hoja.filas[encabezado])
  const vuelos: VueloLeido[] = []
  for (let i = encabezado + 1; i < hoja.filas.length; i++) {
    const c = (columna: number): ValorLeido => celda(hoja, i, columna)
    const origen = textoDeCelda(c(6)).toUpperCase()
    const destino = textoDeCelda(c(7)).toUpperCase()
    const piloto = textoDeCelda(c(14))
    // La columna A suele traer consecutivos aunque la fila esté vacía: una fila es de datos
    // si tiene fecha, ruta o piloto.
    if (textoDeCelda(c(2)) === '' && origen === '' && destino === '' && piloto === '') continue
    const problemas: string[] = []
    const avisos: string[] = []
    const fecha = fechaDeCelda(c(2))
    if (fecha === null) problemas.push('La fecha no es válida.')
    const encendido = horaDeCelda(c(8))
    const apagado = horaDeCelda(c(9))
    const despegue = horaDeCelda(c(11))
    const aterrizaje = horaDeCelda(c(12))
    const totalMin = duracionDeCelda(c(10)) ?? diferenciaDeHoras(encendido, apagado)
    if (totalMin === null) problemas.push('No tiene tiempo total.')
    const vueloMin = duracionDeCelda(c(13)) ?? diferenciaDeHoras(despegue, aterrizaje)
    if (vueloMin === null) avisos.push('No tiene tiempo de vuelo: se carga en 0.')
    vuelos.push({
      hoja: hoja.nombre,
      fila: i + 1,
      numero: numeroDeCelda(c(0)),
      numeroHoja: numeroDeCelda(c(1)),
      fecha,
      matricula: normalizarMatricula(textoDeCelda(c(5))) || matriculaPorDefecto,
      origen,
      destino,
      encendido,
      apagado,
      despegue,
      aterrizaje,
      totalMin,
      vueloMin,
      piloto,
      copiloto: textoDeCelda(c(15)),
      operador: operadorDeCelda(c(16)),
      observaciones: textoDeCelda(c(17)),
      combustible: combustibles.flatMap(({ columna, titulo }) => {
        const valor = textoDeCelda(c(columna))
        return valor === '' ? [] : [{ titulo, valor }]
      }),
      problemas,
      avisos,
    })
  }
  return vuelos
}

type TipoDeVueloImportado = 'ferry' | 'survey' | 'test_flight' | 'entrenamiento'

/** Tipo de vuelo según las observaciones (prototipo `tipoDe`); null si no se reconoce. */
export function tipoDeVueloDeObservaciones(observaciones: string): TipoDeVueloImportado | null {
  const texto = normalizarTexto(observaciones)
  if (/FERRY/.test(texto)) return 'ferry'
  if (/SURVEY/.test(texto)) return 'survey'
  if (/TEST|PRUEBA|COMPROBA/.test(texto)) return 'test_flight'
  if (/ENTREN|TRAINING|PROFICIEN|CHEQUEO|CHECK/.test(texto)) return 'entrenamiento'
  return null
}

// --- HORAS y PROGRAMACIÓN ------------------------------------------------------------------

/** Horas de un piloto en un día, de una hoja de mes de HORAS DIARIAS. */
export interface HoraLeida {
  hoja: string
  fila: number
  /** Nombre tal como está en el libro ("Capt. Ana Pérez"). */
  nombre: string
  fecha: string
  minutos: number
}

/** Estado de un piloto en un día, de una hoja de mes de PROGRAMACIÓN. */
export interface DiaLeido {
  hoja: string
  fila: number
  nombre: string
  fecha: string
  estado: EstadoProgramacion
}

/** Una celda de programación que no se pudo traducir a un estado. */
export interface CeldaNoReconocida {
  hoja: string
  fila: number
  nombre: string
  fecha: string
  texto: string
}

const ESTADO_DE_LETRA: ReadonlyMap<string, EstadoProgramacion> = new Map<
  string,
  EstadoProgramacion
>([
  ...(Object.entries(LETRA_DE_ESTADO) as [EstadoProgramacion, string][]).map(
    ([estado, letra]): [string, EstadoProgramacion] => [letra, estado],
  ),
  ['V/E', 'vuelo'],
])

/** Una fila de piloto de una hoja de mes: su nombre, su número de fila y sus celdas por día. */
interface FilaDePiloto {
  fila: number
  nombre: string
  dias: { fecha: string; valor: ValorLeido }[]
}

function filasDePilotos(
  hoja: HojaLeida,
  anioMes: string,
  filaInicial: number,
  cantidad: number,
): FilaDePiloto[] {
  const total = diasDelMes(anioMes)
  const filas: FilaDePiloto[] = []
  for (let i = filaInicial - 1; i < filaInicial - 1 + cantidad; i++) {
    const nombre = textoDeCelda(celda(hoja, i, 0))
    if (nombre === '' || normalizarTexto(nombre).startsWith('TOTAL')) continue
    filas.push({
      fila: i + 1,
      nombre,
      dias: Array.from({ length: total }, (_, d) => ({
        fecha: `${anioMes}-${dosCifras(d + 1)}`,
        valor: celda(hoja, i, d + 1),
      })),
    })
  }
  return filas
}

/**
 * Filas de pilotos que se miran en HORAS (10 a 15): la plantilla actual trae 5 (10 a 14) y el formato
 * anterior 6 (10 a 15); solo se leen las que tienen nombre. Decisión de Darío (ADR-0014): se confirma con
 * los archivos reales en la Fase 9. La fila 16 en adelante es el resumen semanal.
 */
const FILAS_DE_PILOTOS_EN_HORAS = 6

/** Horas de cada piloto por día de una hoja de mes de HORAS (celdas vacías o en 0: no hay horas). */
export function leerHoras(hoja: HojaLeida, anioMes: string): HoraLeida[] {
  return filasDePilotos(hoja, anioMes, PLANTILLA_HORAS.filaPilotos, FILAS_DE_PILOTOS_EN_HORAS)
    .flatMap((piloto) =>
      piloto.dias.map((dia) => ({
        hoja: hoja.nombre,
        fila: piloto.fila,
        nombre: piloto.nombre,
        fecha: dia.fecha,
        minutos: duracionDeCelda(dia.valor) ?? 0,
      })),
    )
    .filter((h) => h.minutos > 0)
}

/** Estados de cada piloto por día de una hoja de mes de PROGRAMACIÓN, y lo que no se reconoció. */
export function leerProgramacion(
  hoja: HojaLeida,
  anioMes: string,
): { dias: DiaLeido[]; noReconocidas: CeldaNoReconocida[] } {
  const dias: DiaLeido[] = []
  const noReconocidas: CeldaNoReconocida[] = []
  for (const piloto of filasDePilotos(
    hoja,
    anioMes,
    PLANTILLA_PROGRAMACION.filaPilotos,
    PLANTILLA_PROGRAMACION.pilotosPorHoja,
  )) {
    for (const dia of piloto.dias) {
      const texto = textoDeCelda(dia.valor)
      if (texto === '') continue
      const estado = ESTADO_DE_LETRA.get(texto.toUpperCase())
      const comun = {
        hoja: hoja.nombre,
        fila: piloto.fila,
        nombre: piloto.nombre,
        fecha: dia.fecha,
      }
      if (estado === undefined) noReconocidas.push({ ...comun, texto })
      else dias.push({ ...comun, estado })
    }
  }
  return { dias, noReconocidas }
}
