/**
 * Bitácora de horas de pilotos (Fase 9.3a, ADR-0019). Reglas decididas por Darío el 12-dic-2026.
 *
 * - Un renglón por FECHA (la reportada en el vuelo) y AERONAVE. Los vuelos del renglón van por hora y las
 *   ETAPAS se encadenan («SKGY - SKPE - SKGY»); si un vuelo no sale de donde llegó el anterior,
 *   se separa con « / » («SKGY - SKPE / SKAR - SKGY»).
 * - Columna según el cargo en ese vuelo: copiloto → COPILOTO; piloto → AUTÓNOMO.
 * - Visual → Día; instrumentos → Instrum. NOCHE = minutos de vuelo (despegue a aterrizaje) entre
 *   18:00 y 06:00 hora Colombia, aunque el vuelo cruce la medianoche. La noche se descuenta
 *   primero del visual y, si no alcanza, de instrumentos. La noche va completa aunque visual +
 *   instrumentos no alcancen (decisión de Darío).
 * - Las horas de un vuelo reportado en UTC se pasan a hora Colombia (UTC − 5 h, ADR-0020) para la
 *   noche y el orden: el mismo vuelo reportado en COL o en UTC da la misma bitácora.
 * - TIEMPO TOTAL = tiempo total del reporte (encendido a apagado).
 * - SIMULADOR y ESCUELA quedan en 0: la app aún no registra simulador ni vuelos de escuela.
 * - Vuelos sin hora de despegue o aterrizaje (importados): cuentan sin noche y quedan «por
 *   verificar» para que el director los complete.
 * - TOTAL ANTERIOR = horas previas del piloto + vuelos de la app DESPUÉS de la fecha de corte y
 *   antes del periodo. Los vuelos en la fecha de corte o antes no se cuentan: ya están en las
 *   horas previas (bitácora en papel).
 *
 * Funciones puras: sin React ni E/S. Las horas en minutos enteros; las fechas "AAAA-MM-DD".
 */
import { esFechaValida, partesDeFecha } from './horas'
import { PLANTILLA_BITACORA, type ColumnaDeHorasDeBitacora } from './plantillas'
import { finDelMes, NOMBRES_DE_MES } from './reportesAerocivil'
import {
  horaEnColombia,
  minutosEnColombiaDesdeLaFecha,
  type ReferenciaHoraria,
} from './referenciaHoraria'
import { MINUTOS_POR_DIA, parsearHora } from './tiempos'

/** Inicio y fin de la noche, hora Colombia (equivale a 23:00–11:00 UTC). Único lugar. */
export const INICIO_DE_LA_NOCHE = '18:00'
export const FIN_DE_LA_NOCHE = '06:00'

/** Renglones de datos por hoja de la bitácora (filas 3 a 13 de la plantilla). */
export const RENGLONES_POR_HOJA = PLANTILLA_BITACORA.renglonesPorHoja

/** Columnas de horas en el orden de la plantilla (M … X). */
export const COLUMNAS_DE_HORAS = Object.keys(
  PLANTILLA_BITACORA.columnasDeHoras,
) as ColumnaDeHorasDeBitacora[]

/** Minutos de cada columna de horas. */
export type HorasDeBitacora = Record<ColumnaDeHorasDeBitacora, number>

/** Grupo y nombre de cada columna, como los muestra la plantilla (pantalla y formularios). */
export const ETIQUETA_DE_COLUMNA: Record<
  ColumnaDeHorasDeBitacora,
  { grupo: string; nombre: string }
> = {
  simulador: { grupo: 'Simulador', nombre: 'Entrenador' },
  escuelaDobleComando: { grupo: 'Escuela de entrenamiento', nombre: 'Doble comando día' },
  escuelaSolo: { grupo: 'Escuela de entrenamiento', nombre: 'Solo' },
  escuelaNoche: { grupo: 'Escuela de entrenamiento', nombre: 'Noche' },
  escuelaInstrumentosSim: { grupo: 'Escuela de entrenamiento', nombre: 'Instrum. sim.' },
  copilotoDia: { grupo: 'Copiloto', nombre: 'Día' },
  copilotoNoche: { grupo: 'Copiloto', nombre: 'Noche' },
  copilotoInstrumentos: { grupo: 'Copiloto', nombre: 'Instrum.' },
  autonomoDia: { grupo: 'Autónomo', nombre: 'Día' },
  autonomoNoche: { grupo: 'Autónomo', nombre: 'Noche' },
  autonomoInstrumentos: { grupo: 'Autónomo', nombre: 'Instrum.' },
  tiempoTotal: { grupo: 'Tiempo total', nombre: 'Tiempo total' },
}

/** «Copiloto · Día», o solo el nombre si coincide con el grupo. */
export function etiquetaDeColumna(columna: ColumnaDeHorasDeBitacora): string {
  const { grupo, nombre } = ETIQUETA_DE_COLUMNA[columna]
  return grupo === nombre ? nombre : `${grupo} · ${nombre}`
}

export type ClaseDeAeronave = 'Bimo' | 'Mono'
export const CLASES_DE_AERONAVE: readonly ClaseDeAeronave[] = ['Bimo', 'Mono']

/** Características del avión (columnas B a G). */
export interface AeronaveDeBitacora {
  id: string
  matricula: string
  marca: string | null
  clase: ClaseDeAeronave | null
  tipo: string | null
  marcaMotor: string | null
  hp: number | null
}

/** Vuelo tal como lo necesita la bitácora. Horas "HH:MM" tal como se reportaron, o null. */
export interface VueloDeBitacora {
  id: string
  fecha: string
  pilotoId: string
  copilotoId: string | null
  aeronave: AeronaveDeBitacora
  origen: string
  destino: string
  horaEncendido: string | null
  horaDespegue: string | null
  horaAterrizaje: string | null
  /** En qué referencia están las tres horas (COL o UTC). */
  referencia: ReferenciaHoraria
  tiempoTotalMin: number
  tiempoVisualMin: number | null
  tiempoInstrumentosMin: number | null
}

/** Horas de la bitácora en papel hasta la fecha de corte (Tripulación → horas previas). */
export interface HorasPrevias {
  fechaCorte: string | null
  horas: HorasDeBitacora
}

export interface RenglonDeBitacora {
  fecha: string
  aeronave: AeronaveDeBitacora
  etapas: string
  vueloIds: string[]
  horas: HorasDeBitacora
}

/** Una hoja: hasta 11 renglones y sus tres filas de totales (por columna). */
export interface HojaDeBitacora {
  renglones: RenglonDeBitacora[]
  total: HorasDeBitacora
  totalAnterior: HorasDeBitacora
  granTotal: HorasDeBitacora
}

/** Vuelo sin hora de despegue o aterrizaje: cuenta sin noche hasta que el director lo complete. */
export interface VueloPorVerificar {
  id: string
  fecha: string
  matricula: string
  etapa: string
}

export interface Bitacora {
  renglones: RenglonDeBitacora[]
  hojas: HojaDeBitacora[]
  /** TOTAL, TOTAL ANTERIOR y GRAN TOTAL de todo el periodo (la tabla de la pantalla). */
  total: HorasDeBitacora
  totalAnterior: HorasDeBitacora
  granTotal: HorasDeBitacora
  porVerificar: VueloPorVerificar[]
}

export function horasEnCero(): HorasDeBitacora {
  return Object.fromEntries(COLUMNAS_DE_HORAS.map((c) => [c, 0])) as HorasDeBitacora
}

export function sumarHoras(a: HorasDeBitacora, b: HorasDeBitacora): HorasDeBitacora {
  return Object.fromEntries(COLUMNAS_DE_HORAS.map((c) => [c, a[c] + b[c]])) as HorasDeBitacora
}

function minutosDeHora(texto: string): number {
  return parsearHora(texto) as number
}

/**
 * Minutos de vuelo entre INICIO_DE_LA_NOCHE y FIN_DE_LA_NOCHE (hora Colombia), del despegue al
 * aterrizaje; si el aterrizaje es más temprano que el despegue, el vuelo cruzó la medianoche.
 * null si falta alguna de las dos horas o no es "HH:MM".
 */
export function minutosNocturnos(
  despegue: string | null,
  aterrizaje: string | null,
): number | null {
  const inicio = parsearHora(despegue)
  const finDelDia = parsearHora(aterrizaje)
  if (inicio === null || finDelDia === null) return null
  const fin = finDelDia < inicio ? finDelDia + MINUTOS_POR_DIA : finDelDia
  const desde = minutosDeHora(INICIO_DE_LA_NOCHE)
  const hasta = minutosDeHora(FIN_DE_LA_NOCHE)
  let noche = 0
  // Ventanas de noche del día anterior, del mismo día y del siguiente (el vuelo dura < 24 h).
  for (let dia = -1; dia <= 1; dia++) {
    const a = dia * MINUTOS_POR_DIA + desde
    const b = (dia + 1) * MINUTOS_POR_DIA + hasta
    noche += Math.max(0, Math.min(fin, b) - Math.max(inicio, a))
  }
  return noche
}

/** Día, noche e instrumentos de un vuelo (regla 4 de Darío). */
export function repartirCondiciones(
  visual: number,
  instrumentos: number,
  noche: number,
): { dia: number; noche: number; instrumentos: number } {
  const resto = Math.max(0, noche - visual)
  return {
    dia: Math.max(0, visual - noche),
    noche,
    instrumentos: Math.max(0, instrumentos - resto),
  }
}

/** Minutos nocturnos del vuelo con sus horas pasadas a hora Colombia (null si falta una hora). */
function nocheDelVuelo(v: VueloDeBitacora): number | null {
  return minutosNocturnos(
    horaEnColombia(v.horaDespegue, v.referencia),
    horaEnColombia(v.horaAterrizaje, v.referencia),
  )
}

/** Horas de un vuelo en las columnas del cargo que tuvo el tripulante. */
export function horasDelVuelo(vuelo: VueloDeBitacora, tripulanteId: string): HorasDeBitacora {
  const horas = horasEnCero()
  const noche = nocheDelVuelo(vuelo) ?? 0
  const r = repartirCondiciones(vuelo.tiempoVisualMin ?? 0, vuelo.tiempoInstrumentosMin ?? 0, noche)
  if (vuelo.pilotoId === tripulanteId) {
    horas.autonomoDia = r.dia
    horas.autonomoNoche = r.noche
    horas.autonomoInstrumentos = r.instrumentos
  } else {
    horas.copilotoDia = r.dia
    horas.copilotoNoche = r.noche
    horas.copilotoInstrumentos = r.instrumentos
  }
  horas.tiempoTotal = vuelo.tiempoTotalMin
  return horas
}

/** Hora del vuelo para ordenar (encendido o, si falta, despegue), en hora Colombia. */
function minutoDeOrden(v: VueloDeBitacora): number {
  return (
    minutosEnColombiaDesdeLaFecha(v.horaEncendido, v.referencia) ??
    minutosEnColombiaDesdeLaFecha(v.horaDespegue, v.referencia) ??
    Number.POSITIVE_INFINITY
  )
}

/** Orden por fecha reportada y, dentro de ella, por hora Colombia; sin hora, al final. */
function compararPorFechaYHora(a: VueloDeBitacora, b: VueloDeBitacora): number {
  const porFecha = a.fecha.localeCompare(b.fecha)
  if (porFecha !== 0) return porFecha
  const ma = minutoDeOrden(a)
  const mb = minutoDeOrden(b)
  return ma === mb ? a.id.localeCompare(b.id) : ma < mb ? -1 : 1
}

/** Etapas encadenadas de vuelos ya ordenados por hora. */
export function textoDeEtapas(vuelos: readonly Pick<VueloDeBitacora, 'origen' | 'destino'>[]) {
  let texto = ''
  let ultimoDestino: string | null = null
  for (const v of vuelos) {
    if (ultimoDestino === null) texto = `${v.origen} - ${v.destino}`
    else if (v.origen === ultimoDestino) texto += ` - ${v.destino}`
    else texto += ` / ${v.origen} - ${v.destino}`
    ultimoDestino = v.destino
  }
  return texto
}

/** Renglones de la bitácora: uno por fecha y aeronave, por fecha y hora del primer vuelo. */
export function renglonesDeBitacora(
  vuelos: readonly VueloDeBitacora[],
  tripulanteId: string,
): RenglonDeBitacora[] {
  const ordenados = [...vuelos].sort(compararPorFechaYHora)
  const grupos = new Map<string, VueloDeBitacora[]>()
  for (const v of ordenados) {
    const clave = `${v.fecha}|${v.aeronave.id}`
    grupos.set(clave, [...(grupos.get(clave) ?? []), v])
  }
  return [...grupos.values()].map((grupo) => ({
    fecha: grupo[0].fecha,
    aeronave: grupo[0].aeronave,
    etapas: textoDeEtapas(grupo),
    vueloIds: grupo.map((v) => v.id),
    horas: grupo.reduce((s, v) => sumarHoras(s, horasDelVuelo(v, tripulanteId)), horasEnCero()),
  }))
}

/**
 * Hojas de 11 renglones (siempre al menos una). En cada hoja: TOTAL = esa hoja; TOTAL ANTERIOR =
 * todo lo anterior (hojas previas y `anteriorInicial`); GRAN TOTAL = TOTAL + TOTAL ANTERIOR.
 */
export function hojasDeBitacora(
  renglones: readonly RenglonDeBitacora[],
  anteriorInicial: HorasDeBitacora,
  porHoja = RENGLONES_POR_HOJA,
): HojaDeBitacora[] {
  const hojas: HojaDeBitacora[] = []
  let anterior = anteriorInicial
  for (let i = 0; i === 0 || i < renglones.length; i += porHoja) {
    const deLaHoja = renglones.slice(i, i + porHoja)
    const total = deLaHoja.reduce((s, r) => sumarHoras(s, r.horas), horasEnCero())
    const granTotal = sumarHoras(total, anterior)
    hojas.push({ renglones: deLaHoja, total, totalAnterior: anterior, granTotal })
    anterior = granTotal
  }
  return hojas
}

export interface EntradaDeBitacora {
  tripulanteId: string
  /** Vuelos del tripulante (como piloto o copiloto); los de otros se ignoran. */
  vuelos: readonly VueloDeBitacora[]
  previas: HorasPrevias | null
  desde: string
  hasta: string
}

/** Bitácora de un piloto para un periodo [desde, hasta] (fechas incluidas). */
export function bitacoraDelPiloto(e: EntradaDeBitacora): Bitacora {
  const corte = e.previas?.fechaCorte ?? null
  const propios = e.vuelos.filter(
    (v) =>
      (v.pilotoId === e.tripulanteId || v.copilotoId === e.tripulanteId) &&
      (corte === null || v.fecha > corte),
  )
  const delPeriodo = propios.filter((v) => v.fecha >= e.desde && v.fecha <= e.hasta)
  const anteriores = propios.filter((v) => v.fecha < e.desde)

  const totalAnterior = anteriores.reduce(
    (s, v) => sumarHoras(s, horasDelVuelo(v, e.tripulanteId)),
    e.previas?.horas ?? horasEnCero(),
  )
  const renglones = renglonesDeBitacora(delPeriodo, e.tripulanteId)
  const hojas = hojasDeBitacora(renglones, totalAnterior)
  const total = renglones.reduce((s, r) => sumarHoras(s, r.horas), horasEnCero())

  const porVerificar = [...anteriores, ...delPeriodo]
    .filter((v) => nocheDelVuelo(v) === null)
    .sort(compararPorFechaYHora)
    .map((v) => ({
      id: v.id,
      fecha: v.fecha,
      matricula: v.aeronave.matricula,
      etapa: `${v.origen} - ${v.destino}`,
    }))

  return {
    renglones,
    hojas,
    total,
    totalAnterior,
    granTotal: sumarHoras(total, totalAnterior),
    porVerificar,
  }
}

// --- Periodo, nombres y encabezado ------------------------------------------------------------

export type PeriodoDeBitacora =
  { tipo: 'mes'; anioMes: string } | { tipo: 'rango'; desde: string; hasta: string }

const PATRON_MES = /^\d{4}-(0[1-9]|1[0-2])$/

/** Qué está mal en el periodo elegido, o null si está bien. */
export function errorDelPeriodo(p: PeriodoDeBitacora): string | null {
  if (p.tipo === 'mes') return PATRON_MES.test(p.anioMes) ? null : 'Elige un mes.'
  if (!esFechaValida(p.desde) || !esFechaValida(p.hasta)) return 'Escribe las dos fechas.'
  if (p.desde > p.hasta) return 'La fecha «Desde» no puede ser posterior a «Hasta».'
  return null
}

/** Primer y último día del periodo (válido). */
export function limitesDelPeriodo(p: PeriodoDeBitacora): { desde: string; hasta: string } {
  if (p.tipo === 'mes') return { desde: `${p.anioMes}-01`, hasta: finDelMes(p.anioMes) }
  return { desde: p.desde, hasta: p.hasta }
}

const ddmmaaaa = (fecha: string) => {
  const { anio, mes, dia } = partesDeFecha(fecha)
  return `${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${anio}`
}

/** "diciembre de 2026" o "01/12/2026 a 15/12/2026". */
export function textoDelPeriodo(p: PeriodoDeBitacora): string {
  if (p.tipo === 'mes') {
    const [anio, mes] = p.anioMes.split('-').map(Number)
    return `${NOMBRES_DE_MES[mes - 1].toLowerCase()} de ${anio}`
  }
  return `${ddmmaaaa(p.desde)} a ${ddmmaaaa(p.hasta)}`
}

/** Clave corta del periodo para nombres: "2026-12" o "01-12 a 15-12-26". */
function claveCortaDelPeriodo(p: PeriodoDeBitacora): string {
  if (p.tipo === 'mes') return p.anioMes
  const d = partesDeFecha(p.desde)
  const h = partesDeFecha(p.hasta)
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(d.dia)}-${dos(d.mes)} a ${dos(h.dia)}-${dos(h.mes)}-${dos(h.anio % 100)}`
}

/** Máximo de caracteres del nombre de una hoja de Excel. */
const LARGO_MAXIMO_DE_HOJA = 31

/**
 * Nombre de cada hoja: "<piloto> <periodo>", y " (2)", " (3)"… en las hojas adicionales. Sin los
 * caracteres que Excel no acepta y recortando el nombre del piloto para no pasar de 31.
 */
export function nombreDeHojaDeBitacora(
  piloto: string,
  periodo: PeriodoDeBitacora,
  indice: number,
): string {
  const sufijo = indice === 0 ? '' : ` (${indice + 1})`
  const clave = claveCortaDelPeriodo(periodo)
  const limpio = piloto
    .replace(/[[\]:*?/\\']/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const espacio = LARGO_MAXIMO_DE_HOJA - sufijo.length - clave.length - 1
  return `${limpio.slice(0, espacio).trim()} ${clave}${sufijo}`
}

/** "BITACORA_HORAS_PRUEBA_Piloto_2026-12.xlsx" o "…_2026-12-01_a_2026-12-15.xlsx". */
export function nombreDeArchivoDeBitacora(piloto: string, periodo: PeriodoDeBitacora): string {
  const nombre = piloto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  const clave = periodo.tipo === 'mes' ? periodo.anioMes : `${periodo.desde}_a_${periodo.hasta}`
  return `BITACORA_HORAS_${nombre}_${clave}.xlsx`
}

/** Encabezado de impresión: «Bitácora de horas — <piloto> — <periodo>». */
export function encabezadoDeBitacora(piloto: string, periodo: PeriodoDeBitacora): string {
  return `Bitácora de horas — ${piloto} — ${textoDelPeriodo(periodo)}`
}

/**
 * Matrículas (sin repetir, en orden) de las aeronaves de los renglones a las que les falta marca,
 * clase o tipo: la bitácora las muestra vacías hasta que se completen en Mantenimiento.
 */
export function aeronavesIncompletas(renglones: readonly RenglonDeBitacora[]): string[] {
  const faltan = new Set<string>()
  for (const { aeronave: a } of renglones) {
    if (!a.marca || !a.clase || !a.tipo) faltan.add(a.matricula)
  }
  return [...faltan]
}
