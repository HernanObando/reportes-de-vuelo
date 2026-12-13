/**
 * Reportes mensuales para la Aerocivil en Excel (Fase 7.1, ADR-0010): datos de los tres libros
 * de la compañía (CONTROL DE VUELOS, HORAS DIARIAS QUINCENALES Y MENSUALES PILOTOS y
 * PROGRAMACIÓN PILOTOS) ya calculados para escribirlos en las plantillas. Referencia del
 * prototipo: `fRow`, `fatiga`, `fillHoras`, `fillProg`, `tplData` y `cumRaw` de
 * docs/legacy/reportes_vuelo.html.
 *
 * DIFERENCIAS INTENCIONALES CON EL PROTOTIPO:
 * - Horas: tiempo total (encendido → apagado), como el resto de la app (ADR-0002, decisión 1);
 *   el prototipo usaba el tiempo de vuelo. Incluye las horas importadas (regla de `fh()`).
 * - Nivel de fatiga: los 5 límites al último día del mes (día máximo, quincena mayor, mes,
 *   trimestre que termina ese mes y año hasta fin de mes); el prototipo solo usaba día,
 *   quincenas y mes. El porcentaje se trunca, como en el control de horas de la app.
 * - Nombres: "Capt. " antes del nombre de todos los pilotos y copilotos (decisión de Darío);
 *   el prototipo ponía "CAP. ".
 * - Aeronaves sin hoja en la plantilla de CONTROL: van en una hoja nueva (decisión de Darío);
 *   el prototipo las dejaba fuera.
 *
 * Funciones puras: sin React, sin E/S. Las fechas son "AAAA-MM-DD" de Colombia.
 */
import { minutosEnColombiaDesdeLaFecha, type ReferenciaHoraria } from './referenciaHoraria'
import { PLANTILLA_HORAS, PLANTILLA_PROGRAMACION } from './plantillas'
import {
  acumularHoras,
  diasDelMes,
  minutosPorDia,
  quincenasDelMes,
  registrosDeHoras,
  semanasDelMes,
  type AcumuladosHoras,
  type HorasImportadasDia,
  type RegistroHoras,
  type VueloParaHoras,
} from './horas'
import { evaluarLimites, nivelDeFatiga, type EstadoLimite, type NivelFatiga } from './limites'
import {
  calcularCumplida,
  diasConVueloReportado,
  type DiaProgramacion,
  type EstadoProgramacion,
} from './programacion'
import { MINUTOS_POR_DIA, parsearHora } from './tiempos'

/** Nombres de los meses como los escriben las plantillas (celda B5). */
export const NOMBRES_DE_MES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const

/** Hojas de cada mes en la plantilla de HORAS (ENERO … DICIEMBRE; mapa de plantillas). */
export const HOJAS_DE_HORAS: readonly string[] = PLANTILLA_HORAS.hojasDelMes

/** Hojas de cada mes en la plantilla de PROGRAMACIÓN (ENE … DIC; mapa de plantillas). */
export const HOJAS_DE_PROGRAMACION: readonly string[] = PLANTILLA_PROGRAMACION.hojasDelMes

/** Filas de pilotos que tiene cada hoja de mes de HORAS (mapa de plantillas). */
export const PILOTOS_POR_HOJA = PLANTILLA_HORAS.pilotosPorHoja

/** Letras de la plantilla de programación (ABREVIATURAS; prototipo `ABR`). */
export const LETRA_DE_ESTADO: Record<EstadoProgramacion, string> = {
  vuelo: 'V',
  reserva: 'R',
  libre: 'L',
  simulador: 'S',
  escuela_tierra: 'E',
  blanco: 'B',
  vacaciones: 'VA',
  operaciones: 'O',
}

/** Código, revisión y fecha de revisión de una plantilla (Configuración, P1). */
export interface EncabezadoPlantilla {
  codigo: string
  revision: string
  fechaRevision: string
}

const PATRON_MES = /^(\d{4})-(0[1-9]|1[0-2])$/
const dos = (n: number): string => String(n).padStart(2, '0')

function partesDelMes(anioMes: string): { anio: number; mes: number } {
  const p = PATRON_MES.exec(anioMes)
  if (!p) throw new RangeError(`Mes inválido: "${anioMes}" (se espera "AAAA-MM").`)
  return { anio: Number(p[1]), mes: Number(p[2]) }
}

/** "AAAA-MM" de cada mes del año. */
export function mesesDelAnio(anio: number): string[] {
  return NOMBRES_DE_MES.map((_, i) => `${anio}-${dos(i + 1)}`)
}

/** Último día "AAAA-MM-DD" del mes. */
export function finDelMes(anioMes: string): string {
  return `${anioMes}-${dos(diasDelMes(anioMes))}`
}

/** Número de serie de Excel (sistema 1900) de una fecha "AAAA-MM-DD". Prototipo `serD`. */
export function serialDeFecha(fecha: string): number {
  const [anio, mes, dia] = fecha.split('-').map(Number)
  return Date.UTC(anio, mes - 1, dia) / 86_400_000 + 25_569
}

/** Hora "HH:MM" o "HH:MM:SS" (como la devuelve la base) → fracción del día, o null. */
export function fraccionDeHora(hora: string | null | undefined): number | null {
  const minutos = parsearHora((hora ?? '').slice(0, 5))
  return minutos === null ? null : minutos / MINUTOS_POR_DIA
}

/** Minutos → fracción del día (lo que Excel muestra como H:MM). */
export const fraccionDeMinutos = (minutos: number): number => minutos / MINUTOS_POR_DIA

/** Matrícula sin guion ni espacios y en mayúsculas ("HK-5429" → "HK5429"). */
export function normalizarMatricula(matricula: string): string {
  return matricula.toUpperCase().replace(/[\s-]/g, '')
}

/**
 * Matrícula de una hoja de aeronave de CONTROL DE VUELOS ("TEXTRON GRAND CARAVAN HK-5429" →
 * "HK5429"), o null si el nombre no tiene matrícula. Prototipo: `/HK-?(\d+)/`.
 */
export function matriculaDeHoja(nombreHoja: string): string | null {
  const m = /HK-?(\d+)/i.exec(nombreHoja)
  return m ? `HK${m[1]}` : null
}

/** Prefijo de los pilotos y copilotos en los libros (decisión de Darío). */
export const PREFIJO_TRIPULANTE = 'Capt.'

/**
 * Nombre de un piloto o copiloto como va en los libros: "Capt. Ana Pérez". Vacío si no hay
 * nombre; no repite el prefijo si el nombre ya lo trae.
 */
export function nombreEnReporte(nombre: string): string {
  const limpio = nombre.trim()
  if (limpio === '') return ''
  return /^capt\.?\s/i.test(limpio) ? limpio : `${PREFIJO_TRIPULANTE} ${limpio}`
}

/** Largo máximo del nombre de una hoja de Excel. */
const LARGO_NOMBRE_HOJA = 31

/**
 * Nombre de la hoja nueva de una aeronave sin hoja en la plantilla de CONTROL: "<modelo>
 * <matrícula>" ("B200 HK900"), como las de la plantilla ("TEXTRON GRAND CARAVAN HK-5429").
 * Respeta las reglas de Excel (máximo 31 caracteres; sin : \ / ? * [ ] ni apóstrofo al
 * inicio o al final) y no repite un nombre de `usados` (sin distinguir mayúsculas).
 */
export function nombreDeHojaDeAeronave(
  matricula: string,
  modelo: string | null,
  usados: readonly string[],
): string {
  const limpiar = (texto: string) =>
    texto
      .replace(/[:\\/?*[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^'+|'+$/g, '')
      .trim()
  const mat = limpiar(matricula).slice(0, LARGO_NOMBRE_HOJA)
  const espacioModelo = Math.max(0, LARGO_NOMBRE_HOJA - mat.length - 1)
  const mod = limpiar(modelo ?? '')
    .slice(0, espacioModelo)
    .trim()
  const base = [mod, mat].filter(Boolean).join(' ') || 'AERONAVE'
  const tomados = new Set(usados.map((u) => u.toLowerCase()))
  let nombre = base
  for (let k = 2; tomados.has(nombre.toLowerCase()); k++) {
    const sufijo = ` (${k})`
    nombre = base.slice(0, LARGO_NOMBRE_HOJA - sufijo.length).trim() + sufijo
  }
  return nombre
}

/**
 * Grupos de hasta `porHoja` pilotos (5 en las plantillas), uno por hoja; siempre al menos un
 * grupo (la hoja del mes).
 */
export function gruposDeHoja<T>(pilotos: readonly T[], porHoja = PILOTOS_POR_HOJA): T[][] {
  const grupos: T[][] = []
  for (let i = 0; i < pilotos.length; i += porHoja) {
    grupos.push(pilotos.slice(i, i + porHoja))
  }
  return grupos.length > 0 ? grupos : [[]]
}

/** Nombre de la hoja de cada grupo: "DIC", "DIC (2)", "DIC (3)"… (opción A de Darío). */
export function nombreDeHojaDelGrupo(hojaDelMes: string, indice: number): string {
  return indice === 0 ? hojaDelMes : `${hojaDelMes} (${indice + 1})`
}

// ---------------------------------------------------------------------------------------
// CONTROL DE VUELOS
// ---------------------------------------------------------------------------------------

export interface VueloParaReporte {
  fecha: string
  numeroHoja: string | null
  aeronaveId: string
  origen: string
  destino: string
  horaEncendido: string | null
  horaApagado: string | null
  horaDespegue: string | null
  horaAterrizaje: string | null
  /** Solo para ordenar los vuelos del día por hora Colombia (ADR-0020); no se imprime. */
  referenciaHoraria: ReferenciaHoraria
  tiempoTotalMin: number
  tiempoVueloMin: number
  pilotoId: string
  copilotoId: string | null
  operador: string | null
  observaciones: string | null
}

export interface AeronaveParaReporte {
  id: string
  matricula: string
  modelo: string | null
  activa: boolean
}

export interface TripulanteParaReporte {
  id: string
  nombre: string
}

/** Una fila de la tabla de vuelos (columnas A–R de la plantilla), ya en valores de Excel. */
export interface FilaDeControl {
  /** Columna A en la hoja de la aeronave (consecutivo de sus vuelos). */
  numeroEnAeronave: number
  /** Hoja N°: número si solo tiene dígitos, si no el texto tal cual. */
  hoja: number | string
  fecha: string
  fechaSerial: number
  /** Mes en minúsculas ("diciembre"), como la fórmula TEXT(…,"MMMM"). */
  mes: string
  /** Equipo: el modelo de la aeronave. */
  equipo: string
  matricula: string
  origen: string
  destino: string
  /** Taxi In = encendido; Taxi Out = apagado (+1 día si cruza la medianoche). */
  taxiIn: number | null
  taxiOut: number | null
  tiempoTotal: number
  despegue: number | null
  aterrizaje: number | null
  tiempoVuelo: number
  piloto: string
  copiloto: string
  operador: string
  observaciones: string
}

/** Hora de fin como fracción, sumando un día si es menor que la de inicio (cruce de medianoche). */
function finTrasInicio(inicio: number | null, fin: number | null): number | null {
  if (fin === null) return null
  return inicio !== null && fin < inicio ? fin + 1 : fin
}

/**
 * Minuto del día del encendido en hora Colombia, para ordenar los vuelos de una fecha; un vuelo
 * sin hora de encendido va primero, como antes de la referencia horaria.
 */
function minutoDelDia(v: VueloParaReporte): number {
  const minutos = minutosEnColombiaDesdeLaFecha(v.horaEncendido?.slice(0, 5), v.referenciaHoraria)
  return minutos ?? Number.NEGATIVE_INFINITY
}

/**
 * Filas de CONTROL DE VUELOS: los vuelos del año hasta el fin del mes elegido (decisión de
 * Darío: como el prototipo), ordenados por fecha y, dentro del día, por hora de encendido en
 * Colombia (ADR-0020). Las horas se imprimen tal como se reportaron.
 */
export function filasDeControl(
  vuelos: readonly VueloParaReporte[],
  aeronaves: readonly AeronaveParaReporte[],
  tripulantes: readonly TripulanteParaReporte[],
  anioMes: string,
): FilaDeControl[] {
  const { anio } = partesDelMes(anioMes)
  const desde = `${anio}-01-01`
  const hasta = finDelMes(anioMes)
  const aeronavePorId = new Map(aeronaves.map((a) => [a.id, a]))
  const nombrePorId = new Map(tripulantes.map((t) => [t.id, t.nombre]))
  const nombre = (id: string | null): string => (id === null ? '' : (nombrePorId.get(id) ?? ''))
  const delPeriodo = vuelos
    .filter((v) => v.fecha >= desde && v.fecha <= hasta)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || minutoDelDia(a) - minutoDelDia(b))
  const porAeronave = new Map<string, number>()
  return delPeriodo.map((v) => {
    const aeronave = aeronavePorId.get(v.aeronaveId)
    const matricula = aeronave?.matricula ?? ''
    const numeroEnAeronave = (porAeronave.get(matricula) ?? 0) + 1
    porAeronave.set(matricula, numeroEnAeronave)
    const taxiIn = fraccionDeHora(v.horaEncendido)
    const despegue = fraccionDeHora(v.horaDespegue)
    const hoja = (v.numeroHoja ?? '').trim()
    return {
      numeroEnAeronave,
      hoja: /^\d+$/.test(hoja) ? Number(hoja) : hoja,
      fecha: v.fecha,
      fechaSerial: serialDeFecha(v.fecha),
      mes: NOMBRES_DE_MES[Number(v.fecha.slice(5, 7)) - 1].toLowerCase(),
      equipo: aeronave?.modelo ?? '',
      matricula,
      origen: v.origen,
      destino: v.destino,
      taxiIn,
      taxiOut: finTrasInicio(taxiIn, fraccionDeHora(v.horaApagado)),
      tiempoTotal: fraccionDeMinutos(v.tiempoTotalMin),
      despegue,
      aterrizaje: finTrasInicio(despegue, fraccionDeHora(v.horaAterrizaje)),
      tiempoVuelo: fraccionDeMinutos(v.tiempoVueloMin),
      piloto: nombreEnReporte(nombre(v.pilotoId)),
      copiloto: nombreEnReporte(nombre(v.copilotoId)),
      operador: v.operador ?? '',
      observaciones: v.observaciones ?? '',
    }
  })
}

/**
 * Aeronaves que llevan hoja en CONTROL DE VUELOS: las activas de la flota y las que tienen
 * vuelos en las filas (aunque estén inactivas), en el orden recibido.
 */
export function aeronavesDelControl(
  aeronaves: readonly AeronaveParaReporte[],
  filas: readonly FilaDeControl[],
): AeronaveParaReporte[] {
  const conVuelos = new Set(filas.map((f) => normalizarMatricula(f.matricula)))
  return aeronaves.filter((a) => a.activa || conVuelos.has(normalizarMatricula(a.matricula)))
}

/** Texto de la celda «Revisión» de CONTROL DE VUELOS: revisión y fecha ("Rev. Original Abril de 2025"). */
export function textoDeRevision(encabezado: EncabezadoPlantilla): string {
  return `${encabezado.revision} ${encabezado.fechaRevision}`.trim()
}

// ---------------------------------------------------------------------------------------
// HORAS DIARIAS, QUINCENALES Y MENSUALES
// ---------------------------------------------------------------------------------------

/**
 * Acumulados para el nivel de fatiga al cierre del mes: día máximo del mes, la quincena
 * mayor, el mes, el trimestre que termina ese mes (cruza años) y el año hasta fin de mes.
 */
export function acumuladosAlCierreDelMes(
  registros: readonly RegistroHoras[],
  anioMes: string,
): AcumuladosHoras {
  const { anio } = partesDelMes(anioMes)
  const fin = finDelMes(anioMes)
  const dias = minutosPorDia(registros, anioMes)
  const [q1, q2] = quincenasDelMes(dias)
  const alFin = acumularHoras(registros, fin)
  const anioHastaFin = registros
    .filter((r) => r.fecha >= `${anio}-01-01` && r.fecha <= fin)
    .reduce((total, r) => total + r.minutos, 0)
  return {
    dia: Math.max(...dias),
    quincena: Math.max(q1, q2),
    mes: alFin.mes,
    trimestre: alFin.trimestre,
    anio: anioHastaFin,
  }
}

const ETIQUETA_DE_ESTADO: Record<EstadoLimite, string> = {
  verde: 'VERDE',
  ambar: 'AMBAR',
  rojo: 'ROJO',
}

/** Texto del nivel de fatiga en la plantilla: "VERDE 12 %", "AMBAR 50 %", "ROJO 100 %". */
export function textoDeFatiga(nivel: NivelFatiga): string {
  return `${ETIQUETA_DE_ESTADO[nivel.estado]} ${Math.floor(nivel.porcentaje)} %`
}

export interface PilotoDeHoras {
  id: string
  nombre: string
  /** Minutos de cada día del mes (índice 0 = día 1). */
  minutosPorDia: number[]
  totalMin: number
  /** Semanas 1 (días 1–7), 2 (8–14), 3 (15–21) y 4 (22 a fin de mes). */
  semanasMin: [number, number, number, number]
  /** El límite más exigido de los 5 al cierre del mes. */
  nivel: NivelFatiga
  textoFatiga: string
}

/**
 * Pilotos con horas en el mes (como `tplData().hrs` del prototipo: solo los que volaron), en el
 * orden recibido, con sus minutos por día, total, semanas y nivel de fatiga.
 */
export function horasDePilotosDelMes(
  tripulantes: readonly TripulanteParaReporte[],
  vuelos: readonly VueloParaHoras[],
  importadas: readonly HorasImportadasDia[],
  anioMes: string,
): PilotoDeHoras[] {
  const pilotos: PilotoDeHoras[] = []
  for (const t of tripulantes) {
    const registros = registrosDeHoras(t.id, vuelos, importadas)
    const dias = minutosPorDia(registros, anioMes)
    const totalMin = dias.reduce((s, m) => s + m, 0)
    if (totalMin === 0) continue
    const nivel = nivelDeFatiga(evaluarLimites(acumuladosAlCierreDelMes(registros, anioMes)))
    pilotos.push({
      id: t.id,
      nombre: nombreEnReporte(t.nombre),
      minutosPorDia: dias,
      totalMin,
      semanasMin: semanasDelMes(dias),
      nivel,
      textoFatiga: textoDeFatiga(nivel),
    })
  }
  return pilotos
}

export interface MesDeHoras {
  anioMes: string
  pilotos: PilotoDeHoras[]
}

/**
 * Los 12 meses del libro de HORAS: de enero al mes elegido con sus pilotos; los meses
 * siguientes sin pilotos (decisión de Darío: la hoja queda sin datos).
 */
export function mesesDeHoras(
  tripulantes: readonly TripulanteParaReporte[],
  vuelos: readonly VueloParaHoras[],
  importadas: readonly HorasImportadasDia[],
  anioMes: string,
): MesDeHoras[] {
  const { anio } = partesDelMes(anioMes)
  return mesesDelAnio(anio).map((m) => ({
    anioMes: m,
    pilotos: m <= anioMes ? horasDePilotosDelMes(tripulantes, vuelos, importadas, m) : [],
  }))
}

// ---------------------------------------------------------------------------------------
// PROGRAMACIÓN DE PILOTOS
// ---------------------------------------------------------------------------------------

export type VarianteProgramacion = 'programada' | 'cumplida'

/** Un día de programacion_dias. */
export interface DiaDeProgramacion {
  tripulanteId: string
  fecha: string
  estadoProgramado: EstadoProgramacion | null
  estadoCumplido: EstadoProgramacion | null
}

export interface PilotoDeProgramacion {
  id: string
  nombre: string
  /** Estado de cada día del mes (índice 0 = día 1). */
  dias: DiaProgramacion[]
  /** Letra de cada día: la de la plantilla, o "" si no está asignado. */
  letras: string[]
}

const letraDe = (estado: DiaProgramacion): string => (estado ? LETRA_DE_ESTADO[estado] : '')

/**
 * Programación de un mes por piloto. La cumplida es la de la app (`calcularCumplida`: ajuste
 * del director, si no día con vuelo reportado = VUELO, si no lo programado). Solo salen los
 * pilotos con algún día distinto de vacío y de BLANCO (como `tplData().prg` del prototipo).
 */
export function programacionDelMes(
  tripulantes: readonly TripulanteParaReporte[],
  dias: readonly DiaDeProgramacion[],
  vuelos: readonly VueloParaHoras[],
  importadas: readonly HorasImportadasDia[],
  anioMes: string,
  variante: VarianteProgramacion,
): PilotoDeProgramacion[] {
  const n = diasDelMes(anioMes)
  const porClave = new Map(dias.map((d) => [`${d.tripulanteId}|${d.fecha}`, d]))
  const pilotos: PilotoDeProgramacion[] = []
  for (const t of tripulantes) {
    const fechas = Array.from({ length: n }, (_, i) => `${anioMes}-${dos(i + 1)}`)
    const filas = fechas.map((f) => porClave.get(`${t.id}|${f}`))
    const programada = filas.map((f) => f?.estadoProgramado ?? null)
    const estados =
      variante === 'programada'
        ? programada
        : calcularCumplida(
            programada,
            diasConVueloReportado(registrosDeHoras(t.id, vuelos, importadas), anioMes),
            filas.map((f) => f?.estadoCumplido ?? null),
          ).dias
    if (!estados.some((e) => e !== null && e !== 'blanco')) continue
    pilotos.push({
      id: t.id,
      nombre: nombreEnReporte(t.nombre),
      dias: estados,
      letras: estados.map(letraDe),
    })
  }
  return pilotos
}

export interface MesDeProgramacion {
  anioMes: string
  pilotos: PilotoDeProgramacion[]
}

/** Los 12 meses del libro de PROGRAMACIÓN del año. */
export function mesesDeProgramacion(
  tripulantes: readonly TripulanteParaReporte[],
  dias: readonly DiaDeProgramacion[],
  vuelos: readonly VueloParaHoras[],
  importadas: readonly HorasImportadasDia[],
  anio: number,
  variante: VarianteProgramacion,
): MesDeProgramacion[] {
  return mesesDelAnio(anio).map((m) => ({
    anioMes: m,
    pilotos: programacionDelMes(tripulantes, dias, vuelos, importadas, m, variante),
  }))
}

/** Título de la hoja (celda H1): "PROGRAMACION [CUMPLIDA ]PILOTOS  DICIEMBRE 2026". */
export function tituloDeProgramacion(anioMes: string, variante: VarianteProgramacion): string {
  const { anio, mes } = partesDelMes(anioMes)
  const cumplida = variante === 'cumplida' ? 'CUMPLIDA ' : ''
  return `PROGRAMACION ${cumplida}PILOTOS  ${NOMBRES_DE_MES[mes - 1].toUpperCase()} ${anio}`
}

// ---------------------------------------------------------------------------------------
// Archivos
// ---------------------------------------------------------------------------------------

/**
 * Fecha y hora de generación en Colombia: la fecha "AAAA-MM-DD" (celda I2 de CONTROL) y el
 * texto "DD/MM/AAAA HH:MM" de 24 h (DASHBOARD).
 */
export function momentoDeGeneracion(instante: Date): { fecha: string; texto: string } {
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instante)
  const v = Object.fromEntries(partes.map((x) => [x.type, x.value]))
  return {
    fecha: `${v.year}-${v.month}-${v.day}`,
    texto: `${v.day}/${v.month}/${v.year} ${v.hour}:${v.minute}`,
  }
}

export type LibroAerocivil = 'control' | 'horas' | 'programada' | 'cumplida'

const PREFIJO_DE_ARCHIVO: Record<LibroAerocivil, string> = {
  control: 'CONTROL_VUELOS',
  horas: 'HORAS_DIARIAS_QUINCENALES_MENSUALES_PILOTOS',
  programada: 'PROGRAMACION_PILOTOS',
  cumplida: 'PROGRAMACION_PILOTOS_CUMPLIDA',
}

/** Nombre del archivo descargado: "CONTROL_VUELOS_2026-12.xlsx" o ".pdf" (Fase 7.2). */
export function nombreDeArchivo(
  libro: LibroAerocivil,
  anioMes: string,
  formato: 'xlsx' | 'pdf' = 'xlsx',
): string {
  partesDelMes(anioMes)
  return `${PREFIJO_DE_ARCHIVO[libro]}_${anioMes}.${formato}`
}

// ---------------------------------------------------------------------------------------
// PDF (Fase 7.2, ADR-0011)
// ---------------------------------------------------------------------------------------

/** Libros que tienen PDF (la programación programada no se reporta en PDF). */
export type LibroPdf = 'control' | 'horas' | 'cumplida'

/**
 * Hojas del mes que van en el PDF de HORAS o de PROGRAMACIÓN CUMPLIDA: la del mes y las extra
 * si hay más de 5 pilotos ("DICIEMBRE", "DICIEMBRE (2)"…), como las arma el libro de Excel.
 */
export function hojasDelMesParaPdf(
  hojaDelMes: string,
  pilotos: number,
  porHoja = PILOTOS_POR_HOJA,
): string[] {
  return gruposDeHoja(Array.from({ length: pilotos }), porHoja).map((_, g) =>
    nombreDeHojaDelGrupo(hojaDelMes, g),
  )
}

/** "diciembre de 2026". */
function mesEnTexto(anioMes: string): string {
  const { anio, mes } = partesDelMes(anioMes)
  return `${NOMBRES_DE_MES[mes - 1].toLowerCase()} de ${anio}`
}

/** Mensaje cuando un PDF no tiene datos que mostrar (no se genera el archivo). */
export function mensajeSinDatosPdf(libro: LibroPdf, anioMes: string): string {
  const enElMes = mesEnTexto(anioMes)
  switch (libro) {
    case 'control':
      return `No hay vuelos registrados de enero a ${enElMes} en ninguna aeronave: no se generó el PDF de control de vuelos.`
    case 'horas':
      return `Ningún piloto tiene horas en ${enElMes}: no se generó el PDF de horas de pilotos.`
    case 'cumplida':
      return `No hay programación cumplida en ${enElMes}: no se generó el PDF de programación cumplida.`
  }
}

/** Título del PDF (propiedades del documento): "Control de vuelos · diciembre de 2026". */
export function tituloDelPdf(libro: LibroPdf, anioMes: string): string {
  const nombre: Record<LibroPdf, string> = {
    control: 'Control de vuelos',
    horas: 'Horas diarias, quincenales y mensuales de pilotos',
    cumplida: 'Programación cumplida de pilotos',
  }
  return `${nombre[libro]} · ${mesEnTexto(anioMes)}`
}
